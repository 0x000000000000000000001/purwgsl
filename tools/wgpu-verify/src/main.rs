use std::borrow::Cow;
use std::env;
use std::fs;
use std::process;
use std::time::Instant;
use wgpu::util::DeviceExt;

fn validate_wgsl_f64_spv(path: &str) -> Result<String, String> {
    let source = fs::read_to_string(path).map_err(|e| format!("Failed to read {path}: {e}"))?;
    let module = naga::front::wgsl::parse_str(&source)
        .map_err(|e| format!("WGSL f64 parse error in {path}:\n{}", e.emit_to_string(&source)))?;
    let mut validator = naga::valid::Validator::new(
        naga::valid::ValidationFlags::all(),
        naga::valid::Capabilities::default() | naga::valid::Capabilities::FLOAT64,
    );
    let info = validator
        .validate(&module)
        .map_err(|e| format!("WGSL f64 validation error in {path}:\n{}", e.emit_to_string(&source)))?;
    let mut spv_opts = naga::back::spv::Options::default();
    spv_opts.flags.insert(naga::back::spv::WriterFlags::ADJUST_COORDINATE_SPACE);
    let words = naga::back::spv::write_vec(&module, &info, &spv_opts, None)
        .map_err(|e| format!("SPIR-V f64 lowering error for {path}: {e:?}"))?;
    if words.is_empty() {
        return Err(format!("Empty SPIR-V output for {path}"));
    }
    Ok(format!("VALID WGSL f64 + SPIR-V ({} words)", words.len()))
}

fn validate_wgsl(path: &str) -> Result<String, String> {
    let source = fs::read_to_string(path).map_err(|e| format!("Failed to read {path}: {e}"))?;
    let module = naga::front::wgsl::parse_str(&source)
        .map_err(|e| format!("WGSL parse error in {path}:\n{}", e.emit_to_string(&source)))?;

    let mut validator = naga::valid::Validator::new(
        naga::valid::ValidationFlags::all(),
        naga::valid::Capabilities::all(),
    );
    let info = validator
        .validate(&module)
        .map_err(|e| format!("WGSL validation error in {path}:\n{}", e.emit_to_string(&source)))?;

    // Process WGSL pipeline-overridable constants (using defaults) before Metal MSL lowering
    let (msl_module, msl_info) = naga::back::pipeline_constants::process_overrides(
        &module,
        &info,
        &naga::back::PipelineConstants::default(),
    )
    .map_err(|e| format!("Override specialization error for {path}: {e:?}"))?;

    // Also verify Metal Shading Language lowering (Apple Silicon Metal 2.3+ for f16 support)
    let mut msl_options = naga::back::msl::Options::default();
    msl_options.lang_version = (2, 3);
    let msl_pipeline = naga::back::msl::PipelineOptions::default();
    let _ = naga::back::msl::write_string(&msl_module, &msl_info, &msl_options, &msl_pipeline)
        .map_err(|e| format!("MSL lowering error for {path}: {e:?}"))?;

    Ok(source)
}

fn run_compute(
    wgsl_path: &str,
    workgroup_size: u32,
    item_stride: usize,
    params_path: &str,
    items_in_path: &str,
    items_out_path: &str,
    steps: u32,
) -> Result<(), String> {
    let source = validate_wgsl(wgsl_path)?;
    let items_in = fs::read(items_in_path)
        .map_err(|e| format!("Failed to read items input {items_in_path}: {e}"))?;
    if item_stride == 0 || items_in.len() % item_stride != 0 {
        return Err(format!(
            "items input size {} is not a multiple of item_stride {}",
            items_in.len(),
            item_stride
        ));
    }
    let item_count = (items_in.len() / item_stride) as u32;
    let params_bytes = if params_path == "-" {
        None
    } else {
        Some(
            fs::read(params_path)
                .map_err(|e| format!("Failed to read params {params_path}: {e}"))?,
        )
    };

    pollster::block_on(async {
        let instance = wgpu::Instance::default();
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: None,
                force_fallback_adapter: false,
            })
            .await
            .map_err(|e| format!("{}: {e}", "No WebGPU/Metal adapter available"))?;

        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default())
            .await
            .map_err(|e| format!("request_device failed: {e}"))?;

        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some(wgsl_path),
            source: wgpu::ShaderSource::Wgsl(source.into()),
        });

        let pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("purwgsl-compute"),
            layout: None,
            module: &shader,
            entry_point: Some("main"),
            compilation_options: Default::default(),
            cache: None,
        });

        let items_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("buf_items"),
            size: items_in.len() as u64,
            usage: wgpu::BufferUsages::STORAGE
                | wgpu::BufferUsages::COPY_DST
                | wgpu::BufferUsages::COPY_SRC,
            mapped_at_creation: false,
        });
        queue.write_buffer(&items_buf, 0, &items_in);

        let readback_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("readback"),
            size: items_in.len() as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let params_buf = params_bytes.as_ref().map(|bytes| {
            let b = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("u_params"),
                size: bytes.len() as u64,
                usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&b, 0, bytes);
            b
        });

        let bind_group = if let Some(ref pbuf) = params_buf {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bg"),
                layout: &pipeline.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry {
                        binding: 0,
                        resource: pbuf.as_entire_binding(),
                    },
                    wgpu::BindGroupEntry {
                        binding: 1,
                        resource: items_buf.as_entire_binding(),
                    },
                ],
            })
        } else {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bg"),
                layout: &pipeline.get_bind_group_layout(0),
                entries: &[wgpu::BindGroupEntry {
                    binding: 0,
                    resource: items_buf.as_entire_binding(),
                }],
            })
        };

        let workgroups = (item_count + workgroup_size - 1) / workgroup_size;

        // Wait for uploads before timing compute dispatch
        let _ = device.poll(wgpu::PollType::Wait);
        let t0 = Instant::now();

        let mut encoder = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("compute-encoder"),
        });
        {
            let mut pass = encoder.begin_compute_pass(&wgpu::ComputePassDescriptor::default());
            pass.set_pipeline(&pipeline);
            pass.set_bind_group(0, &bind_group, &[]);
            for _ in 0..steps {
                pass.dispatch_workgroups(workgroups, 1, 1);
            }
        }
        queue.submit(Some(encoder.finish()));
        let _ = device.poll(wgpu::PollType::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        let mut copy_enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor::default());
        copy_enc.copy_buffer_to_buffer(&items_buf, 0, &readback_buf, 0, items_in.len() as u64);
        queue.submit(Some(copy_enc.finish()));

        let slice = readback_buf.slice(..);
        let (tx, rx) = std::sync::mpsc::channel();
        slice.map_async(wgpu::MapMode::Read, move |res| {
            let _ = tx.send(res);
        });
        let _ = device.poll(wgpu::PollType::Wait);
        rx.recv()
            .map_err(|e| format!("map_async recv failed: {e}"))?
            .map_err(|e| format!("map_async failed: {e:?}"))?;

        let data = slice.get_mapped_range();
        fs::write(items_out_path, &data)
            .map_err(|e| format!("Failed to write {items_out_path}: {e}"))?;
        drop(data);
        readback_buf.unmap();

        println!(
            "{{\"adapter\":{:?},\"backend\":{:?},\"items\":{},\"steps\":{},\"gpuMs\":{:.4}}}",
            adapter_info.name,
            format!("{:?}", adapter_info.backend),
            item_count,
            steps,
            gpu_ms
        );
        Ok(())
    })
}

fn run_pingpong(
    wgsl_path: &str,
    workgroup_size: u32,
    item_stride: usize,
    params_path: &str,
    items_in_path: &str,
    items_out_path: &str,
    steps: u32,
) -> Result<(), String> {
    let source = validate_wgsl(wgsl_path)?;
    let items_in = fs::read(items_in_path)
        .map_err(|e| format!("Failed to read items input {items_in_path}: {e}"))?;
    if item_stride == 0 || items_in.len() % item_stride != 0 {
        return Err(format!(
            "items input size {} is not a multiple of item_stride {}",
            items_in.len(),
            item_stride
        ));
    }
    let item_count = (items_in.len() / item_stride) as u32;
    let params_bytes = if params_path == "-" {
        None
    } else {
        Some(
            fs::read(params_path)
                .map_err(|e| format!("Failed to read params {params_path}: {e}"))?,
        )
    };

    pollster::block_on(async {
        let instance = wgpu::Instance::default();
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: None,
                force_fallback_adapter: false,
            })
            .await
            .map_err(|e| format!("{}: {e}", "No WebGPU/Metal adapter available"))?;

        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default())
            .await
            .map_err(|e| format!("request_device failed: {e}"))?;

        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some(wgsl_path),
            source: wgpu::ShaderSource::Wgsl(source.into()),
        });

        let pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("purwgsl-pingpong"),
            layout: None,
            module: &shader,
            entry_point: Some("main"),
            compilation_options: Default::default(),
            cache: None,
        });

        let buf_a = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("buf_a"),
            size: items_in.len() as u64,
            usage: wgpu::BufferUsages::STORAGE
                | wgpu::BufferUsages::COPY_DST
                | wgpu::BufferUsages::COPY_SRC,
            mapped_at_creation: false,
        });
        let buf_b = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("buf_b"),
            size: items_in.len() as u64,
            usage: wgpu::BufferUsages::STORAGE
                | wgpu::BufferUsages::COPY_DST
                | wgpu::BufferUsages::COPY_SRC,
            mapped_at_creation: false,
        });
        queue.write_buffer(&buf_a, 0, &items_in);

        let readback_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("readback"),
            size: items_in.len() as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let params_buf = params_bytes.as_ref().map(|bytes| {
            let b = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("u_params"),
                size: bytes.len() as u64,
                usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&b, 0, bytes);
            b
        });

        let make_bg = |in_buf: &wgpu::Buffer, out_buf: &wgpu::Buffer| {
            if let Some(ref pbuf) = params_buf {
                device.create_bind_group(&wgpu::BindGroupDescriptor {
                    label: Some("bg-pp"),
                    layout: &pipeline.get_bind_group_layout(0),
                    entries: &[
                        wgpu::BindGroupEntry {
                            binding: 0,
                            resource: pbuf.as_entire_binding(),
                        },
                        wgpu::BindGroupEntry {
                            binding: 1,
                            resource: in_buf.as_entire_binding(),
                        },
                        wgpu::BindGroupEntry {
                            binding: 2,
                            resource: out_buf.as_entire_binding(),
                        },
                    ],
                })
            } else {
                device.create_bind_group(&wgpu::BindGroupDescriptor {
                    label: Some("bg-pp"),
                    layout: &pipeline.get_bind_group_layout(0),
                    entries: &[
                        wgpu::BindGroupEntry {
                            binding: 0,
                            resource: in_buf.as_entire_binding(),
                        },
                        wgpu::BindGroupEntry {
                            binding: 1,
                            resource: out_buf.as_entire_binding(),
                        },
                    ],
                })
            }
        };

        let bg_a_to_b = make_bg(&buf_a, &buf_b);
        let bg_b_to_a = make_bg(&buf_b, &buf_a);
        let workgroups = (item_count + workgroup_size - 1) / workgroup_size;

        let _ = device.poll(wgpu::PollType::Wait);
        let t0 = Instant::now();

        let mut encoder = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("pingpong-encoder"),
        });
        for s in 0..steps {
            let mut pass = encoder.begin_compute_pass(&wgpu::ComputePassDescriptor::default());
            pass.set_pipeline(&pipeline);
            pass.set_bind_group(0, if s % 2 == 0 { &bg_a_to_b } else { &bg_b_to_a }, &[]);
            pass.dispatch_workgroups(workgroups, 1, 1);
        }
        queue.submit(Some(encoder.finish()));
        let _ = device.poll(wgpu::PollType::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        let final_buf = if steps % 2 == 1 { &buf_b } else { &buf_a };
        let mut copy_enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("copy-encoder"),
        });
        copy_enc.copy_buffer_to_buffer(final_buf, 0, &readback_buf, 0, items_in.len() as u64);
        queue.submit(Some(copy_enc.finish()));

        let slice = readback_buf.slice(..);
        let (tx, rx) = std::sync::mpsc::channel();
        slice.map_async(wgpu::MapMode::Read, move |res| {
            let _ = tx.send(res);
        });
        let _ = device.poll(wgpu::PollType::Wait);
        rx.recv()
            .map_err(|e| format!("map_async recv failed: {e}"))?
            .map_err(|e| format!("map_async failed: {e:?}"))?;

        let data = slice.get_mapped_range();
        fs::write(items_out_path, &data)
            .map_err(|e| format!("Failed to write {items_out_path}: {e}"))?;
        drop(data);
        readback_buf.unmap();

        println!(
            "{{\"adapter\":{:?},\"backend\":{:?},\"items\":{},\"steps\":{},\"gpuMs\":{:.4}}}",
            adapter_info.name,
            format!("{:?}", adapter_info.backend),
            item_count,
            steps,
            gpu_ms
        );
        Ok(())
    })
}

fn run_pingpong_2d(
    wgsl_path: &str,
    wg_x: u32,
    wg_y: u32,
    width: u32,
    height: u32,
    item_stride: usize,
    params_path: &str,
    items_in_path: &str,
    items_out_path: &str,
    steps: u32,
) -> Result<(), String> {
    let source = validate_wgsl(wgsl_path)?;
    let items_in = fs::read(items_in_path)
        .map_err(|e| format!("Failed to read items input {items_in_path}: {e}"))?;
    let expected_bytes = (width as usize) * (height as usize) * item_stride;
    if item_stride == 0 || items_in.len() != expected_bytes {
        return Err(format!(
            "items input size {} does not match {}x{}x{} = {}",
            items_in.len(),
            width,
            height,
            item_stride,
            expected_bytes
        ));
    }
    let params_bytes = if params_path == "-" {
        None
    } else {
        Some(
            fs::read(params_path)
                .map_err(|e| format!("Failed to read params {params_path}: {e}"))?,
        )
    };

    pollster::block_on(async {
        let instance = wgpu::Instance::default();
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: None,
                force_fallback_adapter: false,
            })
            .await
            .map_err(|e| format!("{}: {e}", "No WebGPU/Metal adapter available"))?;

        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default())
            .await
            .map_err(|e| format!("request_device failed: {e}"))?;

        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some(wgsl_path),
            source: wgpu::ShaderSource::Wgsl(source.into()),
        });

        let pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("purwgsl-pingpong-2d"),
            layout: None,
            module: &shader,
            entry_point: Some("main"),
            compilation_options: Default::default(),
            cache: None,
        });

        let buf_a = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("buf_a"),
            size: items_in.len() as u64,
            usage: wgpu::BufferUsages::STORAGE
                | wgpu::BufferUsages::COPY_DST
                | wgpu::BufferUsages::COPY_SRC,
            mapped_at_creation: false,
        });
        let buf_b = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("buf_b"),
            size: items_in.len() as u64,
            usage: wgpu::BufferUsages::STORAGE
                | wgpu::BufferUsages::COPY_DST
                | wgpu::BufferUsages::COPY_SRC,
            mapped_at_creation: false,
        });
        queue.write_buffer(&buf_a, 0, &items_in);

        let mut grid_bytes = [0u8; 16];
        grid_bytes[0..4].copy_from_slice(&width.to_le_bytes());
        grid_bytes[4..8].copy_from_slice(&height.to_le_bytes());
        grid_bytes[8..12].copy_from_slice(&1u32.to_le_bytes());
        let grid_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("u_grid"),
            size: 16,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        queue.write_buffer(&grid_buf, 0, &grid_bytes);

        let readback_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("readback"),
            size: items_in.len() as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let params_buf = params_bytes.as_ref().map(|bytes| {
            let b = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("u_params"),
                size: bytes.len() as u64,
                usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&b, 0, bytes);
            b
        });

        let make_bg = |in_buf: &wgpu::Buffer, out_buf: &wgpu::Buffer| {
            if let Some(ref pbuf) = params_buf {
                device.create_bind_group(&wgpu::BindGroupDescriptor {
                    label: Some("bg-pp-2d"),
                    layout: &pipeline.get_bind_group_layout(0),
                    entries: &[
                        wgpu::BindGroupEntry { binding: 0, resource: pbuf.as_entire_binding() },
                        wgpu::BindGroupEntry { binding: 1, resource: in_buf.as_entire_binding() },
                        wgpu::BindGroupEntry { binding: 2, resource: out_buf.as_entire_binding() },
                        wgpu::BindGroupEntry { binding: 3, resource: grid_buf.as_entire_binding() },
                    ],
                })
            } else {
                device.create_bind_group(&wgpu::BindGroupDescriptor {
                    label: Some("bg-pp-2d"),
                    layout: &pipeline.get_bind_group_layout(0),
                    entries: &[
                        wgpu::BindGroupEntry { binding: 0, resource: in_buf.as_entire_binding() },
                        wgpu::BindGroupEntry { binding: 1, resource: out_buf.as_entire_binding() },
                        wgpu::BindGroupEntry { binding: 2, resource: grid_buf.as_entire_binding() },
                    ],
                })
            }
        };

        let bg_a_to_b = make_bg(&buf_a, &buf_b);
        let bg_b_to_a = make_bg(&buf_b, &buf_a);
        let disp_x = (width + wg_x - 1) / wg_x;
        let disp_y = (height + wg_y - 1) / wg_y;

        let _ = device.poll(wgpu::PollType::Wait);
        let t0 = Instant::now();

        let mut encoder = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("pingpong-2d-encoder"),
        });
        for s in 0..steps {
            let mut pass = encoder.begin_compute_pass(&wgpu::ComputePassDescriptor::default());
            pass.set_pipeline(&pipeline);
            pass.set_bind_group(0, if s % 2 == 0 { &bg_a_to_b } else { &bg_b_to_a }, &[]);
            pass.dispatch_workgroups(disp_x, disp_y, 1);
        }
        queue.submit(Some(encoder.finish()));
        let _ = device.poll(wgpu::PollType::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        let final_buf = if steps % 2 == 1 { &buf_b } else { &buf_a };
        let mut copy_enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("copy-encoder"),
        });
        copy_enc.copy_buffer_to_buffer(final_buf, 0, &readback_buf, 0, items_in.len() as u64);
        queue.submit(Some(copy_enc.finish()));

        let slice = readback_buf.slice(..);
        let (tx, rx) = std::sync::mpsc::channel();
        slice.map_async(wgpu::MapMode::Read, move |res| {
            let _ = tx.send(res);
        });
        let _ = device.poll(wgpu::PollType::Wait);
        rx.recv()
            .map_err(|e| format!("map_async recv failed: {e}"))?
            .map_err(|e| format!("map_async failed: {e:?}"))?;

        let data = slice.get_mapped_range();
        fs::write(items_out_path, &data)
            .map_err(|e| format!("Failed to write {items_out_path}: {e}"))?;
        drop(data);
        readback_buf.unmap();

        println!(
            "{{\"adapter\":{:?},\"backend\":{:?},\"width\":{},\"height\":{},\"steps\":{},\"gpuMs\":{:.4}}}",
            adapter_info.name,
            format!("{:?}", adapter_info.backend),
            width,
            height,
            steps,
            gpu_ms
        );
        Ok(())
    })
}

fn run_render(
    wgsl_path: &str,
    width: u32,
    height: u32,
    params_path: &str,
    rgba_out_path: &str,
) -> Result<(), String> {
    let source = validate_wgsl(wgsl_path)?;
    if width == 0 || height == 0 {
        return Err("Render width and height must be > 0".to_string());
    }
    let params_bytes = if params_path == "-" {
        None
    } else {
        Some(
            fs::read(params_path)
                .map_err(|e| format!("Failed to read params {params_path}: {e}"))?,
        )
    };

    pollster::block_on(async {
        let instance = wgpu::Instance::default();
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: None,
                force_fallback_adapter: false,
            })
            .await
            .map_err(|e| format!("{}: {e}", "No WebGPU/Metal adapter available"))?;

        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default())
            .await
            .map_err(|e| format!("request_device failed: {e}"))?;

        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some(wgsl_path),
            source: wgpu::ShaderSource::Wgsl(source.into()),
        });

        let format = wgpu::TextureFormat::Rgba8Unorm;
        let pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("purwgsl-fragment"),
            layout: None,
            vertex: wgpu::VertexState {
                module: &shader,
                entry_point: Some("vs_main"),
                compilation_options: Default::default(),
                buffers: &[],
            },
            fragment: Some(wgpu::FragmentState {
                module: &shader,
                entry_point: Some("fs_main"),
                compilation_options: Default::default(),
                targets: &[Some(wgpu::ColorTargetState {
                    format,
                    blend: None,
                    write_mask: wgpu::ColorWrites::ALL,
                })],
            }),
            primitive: wgpu::PrimitiveState {
                topology: wgpu::PrimitiveTopology::TriangleList,
                cull_mode: None,
                ..Default::default()
            },
            depth_stencil: None,
            multisample: wgpu::MultisampleState::default(),
            multiview: None,
            cache: None,
        });

        let texture = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("render-target"),
            size: wgpu::Extent3d {
                width,
                height,
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
        });
        let tex_view = texture.create_view(&wgpu::TextureViewDescriptor::default());

        let bind_group = params_bytes.as_ref().map(|bytes| {
            let pbuf = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("u_params"),
                size: bytes.len() as u64,
                usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&pbuf, 0, bytes);
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bg-frag"),
                layout: &pipeline.get_bind_group_layout(0),
                entries: &[wgpu::BindGroupEntry {
                    binding: 0,
                    resource: pbuf.as_entire_binding(),
                }],
            })
        });

        let unpadded_row = width * 4;
        let align = wgpu::COPY_BYTES_PER_ROW_ALIGNMENT;
        let padded_row = ((unpadded_row + align - 1) / align) * align;
        let readback_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("readback-rgba"),
            size: (padded_row * height) as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let _ = device.poll(wgpu::PollType::Wait);
        let t0 = Instant::now();

        let mut encoder = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("render-encoder"),
        });
        {
            let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("fragment-pass"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &tex_view,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Clear(wgpu::Color::BLACK),
                        store: wgpu::StoreOp::Store,
                    },
                })],
                depth_stencil_attachment: None,
                occlusion_query_set: None,
                timestamp_writes: None,
            });
            pass.set_pipeline(&pipeline);
            if let Some(ref bg) = bind_group {
                pass.set_bind_group(0, bg, &[]);
            }
            pass.draw(0..3, 0..1);
        }
        queue.submit(Some(encoder.finish()));
        let _ = device.poll(wgpu::PollType::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        let mut copy_enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("copy-encoder"),
        });
        copy_enc.copy_texture_to_buffer(
            wgpu::TexelCopyTextureInfo {
                texture: &texture,
                mip_level: 0,
                origin: wgpu::Origin3d::ZERO,
                aspect: wgpu::TextureAspect::All,
            },
            wgpu::TexelCopyBufferInfo {
                buffer: &readback_buf,
                layout: wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(padded_row),
                    rows_per_image: Some(height),
                },
            },
            wgpu::Extent3d {
                width,
                height,
                depth_or_array_layers: 1,
            },
        );
        queue.submit(Some(copy_enc.finish()));

        let slice = readback_buf.slice(..);
        let (tx, rx) = std::sync::mpsc::channel();
        slice.map_async(wgpu::MapMode::Read, move |res| {
            let _ = tx.send(res);
        });
        let _ = device.poll(wgpu::PollType::Wait);
        rx.recv()
            .map_err(|e| format!("map_async recv failed: {e}"))?
            .map_err(|e| format!("map_async failed: {e:?}"))?;

        let mapped = slice.get_mapped_range();
        let mut tight = Vec::with_capacity((unpadded_row * height) as usize);
        for row in 0..height as usize {
            let start = row * padded_row as usize;
            tight.extend_from_slice(&mapped[start..start + unpadded_row as usize]);
        }
        fs::write(rgba_out_path, &tight)
            .map_err(|e| format!("Failed to write {rgba_out_path}: {e}"))?;
        drop(mapped);
        readback_buf.unmap();

        println!(
            "{{\"adapter\":{:?},\"backend\":{:?},\"width\":{},\"height\":{},\"gpuMs\":{:.4}}}",
            adapter_info.name,
            format!("{:?}", adapter_info.backend),
            width,
            height,
            gpu_ms
        );
        Ok(())
    })
}

fn parse_vertex_format(s: &str) -> Result<wgpu::VertexFormat, String> {
    match s {
        "float32" => Ok(wgpu::VertexFormat::Float32),
        "float32x2" => Ok(wgpu::VertexFormat::Float32x2),
        "float32x3" => Ok(wgpu::VertexFormat::Float32x3),
        "float32x4" => Ok(wgpu::VertexFormat::Float32x4),
        "sint32" => Ok(wgpu::VertexFormat::Sint32),
        "uint32" => Ok(wgpu::VertexFormat::Uint32),
        "sint32x2" => Ok(wgpu::VertexFormat::Sint32x2),
        "uint32x2" => Ok(wgpu::VertexFormat::Uint32x2),
        other => Err(format!("Unsupported vertex format: {other}")),
    }
}

fn run_render_mesh(
    wgsl_path: &str,
    width: u32,
    height: u32,
    params_path: &str,
    vertices_path: &str,
    indices_path: &str,
    vertex_stride: u64,
    attr_spec: &str,
    rgba_out_path: &str,
    sky_wgsl_path: Option<&str>,
) -> Result<(), String> {
    let source = validate_wgsl(wgsl_path)?;
    let sky_source = match sky_wgsl_path {
        Some(p) if p != "-" => Some(validate_wgsl(p)?),
        _ => None,
    };
    if width == 0 || height == 0 {
        return Err("Render width and height must be > 0".to_string());
    }
    let vertices_bytes = fs::read(vertices_path)
        .map_err(|e| format!("Failed to read vertices {vertices_path}: {e}"))?;
    let indices_bytes = fs::read(indices_path)
        .map_err(|e| format!("Failed to read indices {indices_path}: {e}"))?;
    let index_count = (indices_bytes.len() / 4) as u32;
    let params_bytes = if params_path == "-" {
        None
    } else {
        Some(
            fs::read(params_path)
                .map_err(|e| format!("Failed to read params {params_path}: {e}"))?,
        )
    };

    let mut attrs: Vec<wgpu::VertexAttribute> = Vec::new();
    for (loc, part) in attr_spec.split(',').enumerate() {
        let mut pieces = part.trim().split(':');
        let fmt_str = pieces.next().ok_or("Missing attr format")?;
        let off_str = pieces.next().ok_or("Missing attr offset")?;
        let format = parse_vertex_format(fmt_str)?;
        let offset: u64 = off_str
            .parse()
            .map_err(|_| format!("Invalid attr offset: {off_str}"))?;
        attrs.push(wgpu::VertexAttribute {
            format,
            offset,
            shader_location: loc as u32,
        });
    }

    pollster::block_on(async {
        let instance = wgpu::Instance::default();
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: None,
                force_fallback_adapter: false,
            })
            .await
            .map_err(|e| format!("{}: {e}", "No WebGPU/Metal adapter available"))?;

        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default())
            .await
            .map_err(|e| format!("request_device failed: {e}"))?;

        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some(wgsl_path),
            source: wgpu::ShaderSource::Wgsl(source.into()),
        });

        let color_format = wgpu::TextureFormat::Rgba8Unorm;
        let depth_format = wgpu::TextureFormat::Depth24Plus;
        let vb_layout = wgpu::VertexBufferLayout {
            array_stride: vertex_stride,
            step_mode: wgpu::VertexStepMode::Vertex,
            attributes: &attrs,
        };

        let pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("purwgsl-mesh"),
            layout: None,
            vertex: wgpu::VertexState {
                module: &shader,
                entry_point: Some("vs_main"),
                compilation_options: Default::default(),
                buffers: &[vb_layout],
            },
            fragment: Some(wgpu::FragmentState {
                module: &shader,
                entry_point: Some("fs_main"),
                compilation_options: Default::default(),
                targets: &[Some(wgpu::ColorTargetState {
                    format: color_format,
                    blend: None,
                    write_mask: wgpu::ColorWrites::ALL,
                })],
            }),
            primitive: wgpu::PrimitiveState {
                topology: wgpu::PrimitiveTopology::TriangleList,
                cull_mode: None,
                ..Default::default()
            },
            depth_stencil: Some(wgpu::DepthStencilState {
                format: depth_format,
                depth_write_enabled: true,
                depth_compare: wgpu::CompareFunction::Less,
                stencil: wgpu::StencilState::default(),
                bias: wgpu::DepthBiasState::default(),
            }),
            multisample: wgpu::MultisampleState::default(),
            multiview: None,
            cache: None,
        });

        let sky_pipeline = sky_source.as_ref().map(|src| {
            let sky_shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
                label: Some("purwgsl-sky"),
                source: wgpu::ShaderSource::Wgsl(src.as_str().into()),
            });
            device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some("purwgsl-sky-pipeline"),
                layout: None,
                vertex: wgpu::VertexState {
                    module: &sky_shader,
                    entry_point: Some("vs_main"),
                    compilation_options: Default::default(),
                    buffers: &[],
                },
                fragment: Some(wgpu::FragmentState {
                    module: &sky_shader,
                    entry_point: Some("fs_main"),
                    compilation_options: Default::default(),
                    targets: &[Some(wgpu::ColorTargetState {
                        format: color_format,
                        blend: None,
                        write_mask: wgpu::ColorWrites::ALL,
                    })],
                }),
                primitive: wgpu::PrimitiveState {
                    topology: wgpu::PrimitiveTopology::TriangleList,
                    ..Default::default()
                },
                depth_stencil: Some(wgpu::DepthStencilState {
                    format: depth_format,
                    depth_write_enabled: false,
                    depth_compare: wgpu::CompareFunction::Always,
                    stencil: wgpu::StencilState::default(),
                    bias: wgpu::DepthBiasState::default(),
                }),
                multisample: wgpu::MultisampleState::default(),
                multiview: None,
                cache: None,
            })
        });

        let vbuf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("vbuf"),
            size: vertices_bytes.len() as u64,
            usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        queue.write_buffer(&vbuf, 0, &vertices_bytes);

        let ibuf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("ibuf"),
            size: indices_bytes.len() as u64,
            usage: wgpu::BufferUsages::INDEX | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        queue.write_buffer(&ibuf, 0, &indices_bytes);

        let texture = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("mesh-color"),
            size: wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: color_format,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
        });
        let tex_view = texture.create_view(&wgpu::TextureViewDescriptor::default());

        let depth_tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("mesh-depth"),
            size: wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: depth_format,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
            view_formats: &[],
        });
        let depth_view = depth_tex.create_view(&wgpu::TextureViewDescriptor::default());

        let pbuf = params_bytes.as_ref().map(|bytes| {
            let b = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("u_params"),
                size: bytes.len() as u64,
                usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&b, 0, bytes);
            b
        });

        let bind_group = pbuf.as_ref().map(|b| {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bg-mesh"),
                layout: &pipeline.get_bind_group_layout(0),
                entries: &[wgpu::BindGroupEntry {
                    binding: 0,
                    resource: b.as_entire_binding(),
                }],
            })
        });

        let sky_bind_group = sky_pipeline.as_ref().zip(pbuf.as_ref()).map(|(sp, b)| {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bg-sky"),
                layout: &sp.get_bind_group_layout(0),
                entries: &[wgpu::BindGroupEntry {
                    binding: 0,
                    resource: b.as_entire_binding(),
                }],
            })
        });

        let unpadded_row = width * 4;
        let align = wgpu::COPY_BYTES_PER_ROW_ALIGNMENT;
        let padded_row = ((unpadded_row + align - 1) / align) * align;
        let readback_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("readback-mesh"),
            size: (padded_row * height) as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let _ = device.poll(wgpu::PollType::Wait);
        let t0 = Instant::now();

        let mut encoder = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("mesh-encoder"),
        });
        {
            let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("mesh-pass"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &tex_view,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Clear(wgpu::Color { r: 0.04, g: 0.08, b: 0.16, a: 1.0 }),
                        store: wgpu::StoreOp::Store,
                    },
                })],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                    view: &depth_view,
                    depth_ops: Some(wgpu::Operations {
                        load: wgpu::LoadOp::Clear(1.0),
                        store: wgpu::StoreOp::Store,
                    }),
                    stencil_ops: None,
                }),
                occlusion_query_set: None,
                timestamp_writes: None,
            });
            if let Some(ref sp) = sky_pipeline {
                pass.set_pipeline(sp);
                if let Some(ref sbg) = sky_bind_group {
                    pass.set_bind_group(0, sbg, &[]);
                }
                pass.draw(0..3, 0..1);
            }
            pass.set_pipeline(&pipeline);
            if let Some(ref bg) = bind_group {
                pass.set_bind_group(0, bg, &[]);
            }
            pass.set_vertex_buffer(0, vbuf.slice(..));
            pass.set_index_buffer(ibuf.slice(..), wgpu::IndexFormat::Uint32);
            pass.draw_indexed(0..index_count, 0, 0..1);
        }
        queue.submit(Some(encoder.finish()));
        let _ = device.poll(wgpu::PollType::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        let mut copy_enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("copy-mesh-enc"),
        });
        copy_enc.copy_texture_to_buffer(
            wgpu::TexelCopyTextureInfo {
                texture: &texture,
                mip_level: 0,
                origin: wgpu::Origin3d::ZERO,
                aspect: wgpu::TextureAspect::All,
            },
            wgpu::TexelCopyBufferInfo {
                buffer: &readback_buf,
                layout: wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(padded_row),
                    rows_per_image: Some(height),
                },
            },
            wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
        );
        queue.submit(Some(copy_enc.finish()));

        let slice = readback_buf.slice(..);
        let (tx, rx) = std::sync::mpsc::channel();
        slice.map_async(wgpu::MapMode::Read, move |res| {
            let _ = tx.send(res);
        });
        let _ = device.poll(wgpu::PollType::Wait);
        rx.recv()
            .map_err(|e| format!("map_async recv failed: {e}"))?
            .map_err(|e| format!("map_async failed: {e:?}"))?;

        let mapped = slice.get_mapped_range();
        let mut tight = Vec::with_capacity((unpadded_row * height) as usize);
        for row in 0..height as usize {
            let start = row * padded_row as usize;
            tight.extend_from_slice(&mapped[start..start + unpadded_row as usize]);
        }
        fs::write(rgba_out_path, &tight)
            .map_err(|e| format!("Failed to write {rgba_out_path}: {e}"))?;
        drop(mapped);
        readback_buf.unmap();

        println!(
            "{{\"adapter\":{:?},\"backend\":{:?},\"width\":{},\"height\":{},\"indices\":{},\"gpuMs\":{:.4}}}",
            adapter_info.name,
            format!("{:?}", adapter_info.backend),
            width,
            height,
            index_count,
            gpu_ms
        );
        Ok(())
    })
}

fn parse_attr_spec(attr_spec: &str) -> Result<Vec<wgpu::VertexAttribute>, String> {
    let mut attrs: Vec<wgpu::VertexAttribute> = Vec::new();
    for (loc, part) in attr_spec.split(',').enumerate() {
        let mut pieces = part.trim().split(':');
        let fmt_str = pieces.next().ok_or("Missing attr format")?;
        let off_str = pieces.next().ok_or("Missing attr offset")?;
        let format = parse_vertex_format(fmt_str)?;
        let offset: u64 = off_str
            .parse()
            .map_err(|_| format!("Invalid attr offset: {off_str}"))?;
        attrs.push(wgpu::VertexAttribute {
            format,
            offset,
            shader_location: loc as u32,
        });
    }
    Ok(attrs)
}

#[allow(clippy::too_many_arguments)]
fn run_render_instanced(
    wgsl_path: &str,
    width: u32,
    height: u32,
    params_path: &str,
    instances_path: &str,
    instance_count: u32,
    vertices_path: &str,
    indices_path: &str,
    vertex_stride: u64,
    attr_spec: &str,
    rgba_out_path: &str,
    sky_wgsl_path: Option<&str>,
    track_spec: Option<(&str, &str, &str, u64, &str)>,
    atlas_spec: Option<(&str, u32, u32)>,
    scenery_spec: Option<(&str, u64, &str, &str)>,
) -> Result<(), String> {
    let source = validate_wgsl(wgsl_path)?;
    let sky_source = match sky_wgsl_path {
        Some(p) if p != "-" => Some(validate_wgsl(p)?),
        _ => None,
    };
    let track_loaded = match track_spec {
        Some((t_wgsl, t_v, t_i, t_stride, t_attrs)) => {
            let src = validate_wgsl(t_wgsl)?;
            let vb = fs::read(t_v).map_err(|e| format!("Failed to read {t_v}: {e}"))?;
            let ib = fs::read(t_i).map_err(|e| format!("Failed to read {t_i}: {e}"))?;
            let attrs = parse_attr_spec(t_attrs)?;
            Some((src, vb, ib, t_stride, attrs))
        }
        None => None,
    };
    let atlas_loaded = match atlas_spec {
        Some((p, aw, ah)) if p != "-" && aw > 0 && ah > 0 => {
            let bytes = fs::read(p).map_err(|e| format!("Failed to read atlas {p}: {e}"))?;
            if bytes.len() != (aw as usize) * (ah as usize) * 4 {
                return Err(format!("Atlas size {} != {}x{}x4", bytes.len(), aw, ah));
            }
            Some((bytes, aw, ah))
        }
        _ => None,
    };
    let scenery_loaded = match scenery_spec {
        Some((s_wgsl, s_stride, s_attrs, draws_str)) if s_wgsl != "-" => {
            let src = validate_wgsl(s_wgsl)?;
            let attrs = parse_attr_spec(s_attrs)?;
            let mut draws = Vec::new();
            for item in draws_str.split(';').filter(|s| !s.is_empty()) {
                let parts: Vec<&str> = item.split(':').collect();
                if parts.len() != 4 {
                    return Err(format!("Bad scenery draw spec '{item}' (expected vb:ib:first:count)"));
                }
                let vb = fs::read(parts[0]).map_err(|e| format!("Failed to read {}: {e}", parts[0]))?;
                let ib = fs::read(parts[1]).map_err(|e| format!("Failed to read {}: {e}", parts[1]))?;
                let first: u32 = parts[2].parse().map_err(|e| format!("Bad first_inst: {e}"))?;
                let count: u32 = parts[3].parse().map_err(|e| format!("Bad inst_count: {e}"))?;
                draws.push((vb, ib, first, count));
            }
            Some((src, s_stride, attrs, draws))
        }
        _ => None,
    };

    if width == 0 || height == 0 {
        return Err("Render width and height must be > 0".to_string());
    }
    let vertices_bytes = fs::read(vertices_path)
        .map_err(|e| format!("Failed to read vertices {vertices_path}: {e}"))?;
    let indices_bytes = fs::read(indices_path)
        .map_err(|e| format!("Failed to read indices {indices_path}: {e}"))?;
    let index_count = (indices_bytes.len() / 4) as u32;
    let params_bytes = if params_path == "-" {
        None
    } else {
        Some(fs::read(params_path).map_err(|e| format!("Failed to read params {params_path}: {e}"))?)
    };
    let instances_bytes = if instances_path == "-" {
        None
    } else {
        Some(fs::read(instances_path).map_err(|e| format!("Failed to read instances {instances_path}: {e}"))?)
    };
    let attrs = parse_attr_spec(attr_spec)?;

    pollster::block_on(async {
        let instance = wgpu::Instance::default();
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: None,
                force_fallback_adapter: false,
            })
            .await
            .map_err(|e| format!("{}: {e}", "No WebGPU/Metal adapter available"))?;
        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default())
            .await
            .map_err(|e| format!("request_device failed: {e}"))?;

        let color_format = wgpu::TextureFormat::Rgba8Unorm;
        let depth_format = wgpu::TextureFormat::Depth24Plus;

        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some(wgsl_path),
            source: wgpu::ShaderSource::Wgsl(source.into()),
        });
        let vb_layout = wgpu::VertexBufferLayout {
            array_stride: vertex_stride,
            step_mode: wgpu::VertexStepMode::Vertex,
            attributes: &attrs,
        };
        let pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("purwgsl-instanced"),
            layout: None,
            vertex: wgpu::VertexState {
                module: &shader,
                entry_point: Some("vs_main"),
                compilation_options: Default::default(),
                buffers: &[vb_layout],
            },
            fragment: Some(wgpu::FragmentState {
                module: &shader,
                entry_point: Some("fs_main"),
                compilation_options: Default::default(),
                targets: &[Some(wgpu::ColorTargetState {
                    format: color_format,
                    blend: None,
                    write_mask: wgpu::ColorWrites::ALL,
                })],
            }),
            primitive: wgpu::PrimitiveState {
                topology: wgpu::PrimitiveTopology::TriangleList,
                cull_mode: None,
                ..Default::default()
            },
            depth_stencil: Some(wgpu::DepthStencilState {
                format: depth_format,
                depth_write_enabled: true,
                depth_compare: wgpu::CompareFunction::Less,
                stencil: wgpu::StencilState::default(),
                bias: wgpu::DepthBiasState::default(),
            }),
            multisample: wgpu::MultisampleState::default(),
            multiview: None,
            cache: None,
        });

        let sky_pipeline = sky_source.as_ref().map(|src| {
            let sm = device.create_shader_module(wgpu::ShaderModuleDescriptor {
                label: Some("purwgsl-sky"),
                source: wgpu::ShaderSource::Wgsl(src.as_str().into()),
            });
            device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some("purwgsl-sky-pipeline"),
                layout: None,
                vertex: wgpu::VertexState {
                    module: &sm,
                    entry_point: Some("vs_main"),
                    compilation_options: Default::default(),
                    buffers: &[],
                },
                fragment: Some(wgpu::FragmentState {
                    module: &sm,
                    entry_point: Some("fs_main"),
                    compilation_options: Default::default(),
                    targets: &[Some(wgpu::ColorTargetState {
                        format: color_format,
                        blend: None,
                        write_mask: wgpu::ColorWrites::ALL,
                    })],
                }),
                primitive: wgpu::PrimitiveState::default(),
                depth_stencil: Some(wgpu::DepthStencilState {
                    format: depth_format,
                    depth_write_enabled: false,
                    depth_compare: wgpu::CompareFunction::Always,
                    stencil: wgpu::StencilState::default(),
                    bias: wgpu::DepthBiasState::default(),
                }),
                multisample: wgpu::MultisampleState::default(),
                multiview: None,
                cache: None,
            })
        });

        let track_gpu = track_loaded.as_ref().map(|(src, vb, ib, stride, t_attrs)| {
            let tm = device.create_shader_module(wgpu::ShaderModuleDescriptor {
                label: Some("purwgsl-track"),
                source: wgpu::ShaderSource::Wgsl(src.as_str().into()),
            });
            let tp = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some("purwgsl-track-pipeline"),
                layout: None,
                vertex: wgpu::VertexState {
                    module: &tm,
                    entry_point: Some("vs_main"),
                    compilation_options: Default::default(),
                    buffers: &[wgpu::VertexBufferLayout {
                        array_stride: *stride,
                        step_mode: wgpu::VertexStepMode::Vertex,
                        attributes: t_attrs,
                    }],
                },
                fragment: Some(wgpu::FragmentState {
                    module: &tm,
                    entry_point: Some("fs_main"),
                    compilation_options: Default::default(),
                    targets: &[Some(wgpu::ColorTargetState {
                        format: color_format,
                        blend: None,
                        write_mask: wgpu::ColorWrites::ALL,
                    })],
                }),
                primitive: wgpu::PrimitiveState {
                    topology: wgpu::PrimitiveTopology::TriangleList,
                    cull_mode: None,
                    ..Default::default()
                },
                depth_stencil: Some(wgpu::DepthStencilState {
                    format: depth_format,
                    depth_write_enabled: true,
                    depth_compare: wgpu::CompareFunction::Less,
                    stencil: wgpu::StencilState::default(),
                    bias: wgpu::DepthBiasState::default(),
                }),
                multisample: wgpu::MultisampleState::default(),
                multiview: None,
                cache: None,
            });
            let tvb = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("track-vb"),
                size: vb.len() as u64,
                usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&tvb, 0, vb);
            let tib = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("track-ib"),
                size: ib.len() as u64,
                usage: wgpu::BufferUsages::INDEX | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&tib, 0, ib);
            (tp, tvb, tib, (ib.len() / 4) as u32)
        });

        let vbuf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("inst-vb"),
            size: vertices_bytes.len() as u64,
            usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        queue.write_buffer(&vbuf, 0, &vertices_bytes);

        let ibuf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("inst-ib"),
            size: indices_bytes.len() as u64,
            usage: wgpu::BufferUsages::INDEX | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        queue.write_buffer(&ibuf, 0, &indices_bytes);

        let pbuf = params_bytes.as_ref().map(|bytes| {
            let b = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("u_params"),
                size: bytes.len() as u64,
                usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&b, 0, bytes);
            b
        });
        let inst_buf = instances_bytes.as_ref().map(|bytes| {
            let b = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("buf_instances"),
                size: bytes.len() as u64,
                usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&b, 0, bytes);
            b
        });

        let main_bg = match (&pbuf, &inst_buf) {
            (Some(pb), Some(sb)) => Some(device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bg-inst"),
                layout: &pipeline.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: pb.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: sb.as_entire_binding() },
                ],
            })),
            (Some(pb), None) => Some(device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bg-inst"),
                layout: &pipeline.get_bind_group_layout(0),
                entries: &[wgpu::BindGroupEntry { binding: 0, resource: pb.as_entire_binding() }],
            })),
            (None, Some(sb)) => Some(device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bg-inst"),
                layout: &pipeline.get_bind_group_layout(0),
                entries: &[wgpu::BindGroupEntry { binding: 0, resource: sb.as_entire_binding() }],
            })),
            (None, None) => None,
        };
        let sky_bg = sky_pipeline.as_ref().zip(pbuf.as_ref()).map(|(sp, pb)| {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bg-sky"),
                layout: &sp.get_bind_group_layout(0),
                entries: &[wgpu::BindGroupEntry { binding: 0, resource: pb.as_entire_binding() }],
            })
        });
        let atlas_gpu = atlas_loaded.as_ref().map(|(bytes, aw, ah)| {
            let tex = device.create_texture(&wgpu::TextureDescriptor {
                label: Some("inst-atlas-2d"),
                size: wgpu::Extent3d { width: *aw, height: *ah, depth_or_array_layers: 1 },
                mip_level_count: 1,
                sample_count: 1,
                dimension: wgpu::TextureDimension::D2,
                format: wgpu::TextureFormat::Rgba8Unorm,
                usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
                view_formats: &[],
            });
            queue.write_texture(
                wgpu::TexelCopyTextureInfo {
                    texture: &tex,
                    mip_level: 0,
                    origin: wgpu::Origin3d::ZERO,
                    aspect: wgpu::TextureAspect::All,
                },
                bytes,
                wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(*aw * 4),
                    rows_per_image: Some(*ah),
                },
                wgpu::Extent3d { width: *aw, height: *ah, depth_or_array_layers: 1 },
            );
            let view = tex.create_view(&wgpu::TextureViewDescriptor::default());
            let smp = device.create_sampler(&wgpu::SamplerDescriptor {
                label: Some("inst-atlas-smp"),
                address_mode_u: wgpu::AddressMode::ClampToEdge,
                address_mode_v: wgpu::AddressMode::ClampToEdge,
                address_mode_w: wgpu::AddressMode::ClampToEdge,
                mag_filter: wgpu::FilterMode::Linear,
                min_filter: wgpu::FilterMode::Linear,
                ..Default::default()
            });
            (tex, view, smp)
        });

        let scenery_gpu = scenery_loaded.as_ref().map(|(src, s_stride, s_attrs, draws)| {
            let sm = device.create_shader_module(wgpu::ShaderModuleDescriptor {
                label: Some("purwgsl-scenery"),
                source: wgpu::ShaderSource::Wgsl(src.as_str().into()),
            });
            let sp = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some("purwgsl-scenery-pipeline"),
                layout: None,
                vertex: wgpu::VertexState {
                    module: &sm,
                    entry_point: Some("vs_main"),
                    compilation_options: Default::default(),
                    buffers: &[wgpu::VertexBufferLayout {
                        array_stride: *s_stride,
                        step_mode: wgpu::VertexStepMode::Vertex,
                        attributes: s_attrs,
                    }],
                },
                fragment: Some(wgpu::FragmentState {
                    module: &sm,
                    entry_point: Some("fs_main"),
                    compilation_options: Default::default(),
                    targets: &[Some(wgpu::ColorTargetState {
                        format: color_format,
                        blend: None,
                        write_mask: wgpu::ColorWrites::ALL,
                    })],
                }),
                primitive: wgpu::PrimitiveState {
                    topology: wgpu::PrimitiveTopology::TriangleList,
                    cull_mode: None,
                    ..Default::default()
                },
                depth_stencil: Some(wgpu::DepthStencilState {
                    format: depth_format,
                    depth_write_enabled: true,
                    depth_compare: wgpu::CompareFunction::Less,
                    stencil: wgpu::StencilState::default(),
                    bias: wgpu::DepthBiasState::default(),
                }),
                multisample: wgpu::MultisampleState::default(),
                multiview: None,
                cache: None,
            });
            let gpu_draws: Vec<(wgpu::Buffer, wgpu::Buffer, u32, u32, u32)> = draws
                .iter()
                .map(|(vb, ib, first, count)| {
                    let gvb = device.create_buffer(&wgpu::BufferDescriptor {
                        label: Some("scenery-vb"),
                        size: vb.len() as u64,
                        usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
                        mapped_at_creation: false,
                    });
                    queue.write_buffer(&gvb, 0, vb);
                    let gib = device.create_buffer(&wgpu::BufferDescriptor {
                        label: Some("scenery-ib"),
                        size: ib.len() as u64,
                        usage: wgpu::BufferUsages::INDEX | wgpu::BufferUsages::COPY_DST,
                        mapped_at_creation: false,
                    });
                    queue.write_buffer(&gib, 0, ib);
                    (gvb, gib, (ib.len() / 4) as u32, *first, *count)
                })
                .collect();
            (sp, gpu_draws)
        });

        let track_bg = track_gpu.as_ref().zip(pbuf.as_ref()).map(|((tp, _, _, _), pb)| {
            if let Some((_, ref aview, ref asmp)) = atlas_gpu {
                device.create_bind_group(&wgpu::BindGroupDescriptor {
                    label: Some("bg-track-tex"),
                    layout: &tp.get_bind_group_layout(0),
                    entries: &[
                        wgpu::BindGroupEntry { binding: 0, resource: pb.as_entire_binding() },
                        wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(aview) },
                        wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::Sampler(asmp) },
                    ],
                })
            } else {
                device.create_bind_group(&wgpu::BindGroupDescriptor {
                    label: Some("bg-track"),
                    layout: &tp.get_bind_group_layout(0),
                    entries: &[wgpu::BindGroupEntry { binding: 0, resource: pb.as_entire_binding() }],
                })
            }
        });
        let scenery_bg = scenery_gpu.as_ref().zip(pbuf.as_ref()).map(|((sp, _), pb)| {
            if let Some((_, ref aview, ref asmp)) = atlas_gpu {
                device.create_bind_group(&wgpu::BindGroupDescriptor {
                    label: Some("bg-scenery-tex"),
                    layout: &sp.get_bind_group_layout(0),
                    entries: &[
                        wgpu::BindGroupEntry { binding: 0, resource: pb.as_entire_binding() },
                        wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(aview) },
                        wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::Sampler(asmp) },
                    ],
                })
            } else {
                device.create_bind_group(&wgpu::BindGroupDescriptor {
                    label: Some("bg-scenery"),
                    layout: &sp.get_bind_group_layout(0),
                    entries: &[wgpu::BindGroupEntry { binding: 0, resource: pb.as_entire_binding() }],
                })
            }
        });

        let texture = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("inst-color"),
            size: wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: color_format,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
        });
        let tex_view = texture.create_view(&wgpu::TextureViewDescriptor::default());
        let depth_tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("inst-depth"),
            size: wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: depth_format,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
            view_formats: &[],
        });
        let depth_view = depth_tex.create_view(&wgpu::TextureViewDescriptor::default());

        let unpadded_row = width * 4;
        let align = wgpu::COPY_BYTES_PER_ROW_ALIGNMENT;
        let padded_row = ((unpadded_row + align - 1) / align) * align;
        let readback_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("readback-inst"),
            size: (padded_row * height) as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let _ = device.poll(wgpu::PollType::Wait);
        let t0 = Instant::now();
        let mut encoder = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("inst-encoder"),
        });
        {
            let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("inst-pass"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &tex_view,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Clear(wgpu::Color { r: 0.05, g: 0.09, b: 0.16, a: 1.0 }),
                        store: wgpu::StoreOp::Store,
                    },
                })],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                    view: &depth_view,
                    depth_ops: Some(wgpu::Operations {
                        load: wgpu::LoadOp::Clear(1.0),
                        store: wgpu::StoreOp::Store,
                    }),
                    stencil_ops: None,
                }),
                occlusion_query_set: None,
                timestamp_writes: None,
            });
            if let Some(ref sp) = sky_pipeline {
                pass.set_pipeline(sp);
                if let Some(ref sbg) = sky_bg {
                    pass.set_bind_group(0, sbg, &[]);
                }
                pass.draw(0..3, 0..1);
            }
            if let Some((ref tp, ref tvb, ref tib, t_idx_count)) = track_gpu {
                pass.set_pipeline(tp);
                if let Some(ref tbg) = track_bg {
                    pass.set_bind_group(0, tbg, &[]);
                }
                pass.set_vertex_buffer(0, tvb.slice(..));
                pass.set_index_buffer(tib.slice(..), wgpu::IndexFormat::Uint32);
                pass.draw_indexed(0..t_idx_count, 0, 0..1);
            }
            if let Some((ref sp, ref draws)) = scenery_gpu {
                pass.set_pipeline(sp);
                if let Some(ref scbg) = scenery_bg {
                    pass.set_bind_group(0, scbg, &[]);
                }
                for (gvb, gib, idx_c, first_i, cnt_i) in draws {
                    pass.set_vertex_buffer(0, gvb.slice(..));
                    pass.set_index_buffer(gib.slice(..), wgpu::IndexFormat::Uint32);
                    pass.draw_indexed(0..*idx_c, 0, *first_i..(*first_i + *cnt_i));
                }
            }
            pass.set_pipeline(&pipeline);
            if let Some(ref bg) = main_bg {
                pass.set_bind_group(0, bg, &[]);
            }
            pass.set_vertex_buffer(0, vbuf.slice(..));
            pass.set_index_buffer(ibuf.slice(..), wgpu::IndexFormat::Uint32);
            pass.draw_indexed(0..index_count, 0, 0..instance_count);
        }
        queue.submit(Some(encoder.finish()));
        let _ = device.poll(wgpu::PollType::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        let mut copy_enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("copy-inst-enc"),
        });
        copy_enc.copy_texture_to_buffer(
            wgpu::TexelCopyTextureInfo {
                texture: &texture,
                mip_level: 0,
                origin: wgpu::Origin3d::ZERO,
                aspect: wgpu::TextureAspect::All,
            },
            wgpu::TexelCopyBufferInfo {
                buffer: &readback_buf,
                layout: wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(padded_row),
                    rows_per_image: Some(height),
                },
            },
            wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
        );
        queue.submit(Some(copy_enc.finish()));

        let slice = readback_buf.slice(..);
        let (tx, rx) = std::sync::mpsc::channel();
        slice.map_async(wgpu::MapMode::Read, move |res| {
            let _ = tx.send(res);
        });
        let _ = device.poll(wgpu::PollType::Wait);
        rx.recv()
            .map_err(|e| format!("map_async recv failed: {e}"))?
            .map_err(|e| format!("map_async failed: {e:?}"))?;

        let mapped = slice.get_mapped_range();
        let mut tight = Vec::with_capacity((unpadded_row * height) as usize);
        for row in 0..height as usize {
            let start = row * padded_row as usize;
            tight.extend_from_slice(&mapped[start..start + unpadded_row as usize]);
        }
        fs::write(rgba_out_path, &tight)
            .map_err(|e| format!("Failed to write {rgba_out_path}: {e}"))?;
        drop(mapped);
        readback_buf.unmap();

        println!(
            "{{\"adapter\":{:?},\"backend\":{:?},\"width\":{},\"height\":{},\"indices\":{},\"instances\":{},\"gpuMs\":{:.4}}}",
            adapter_info.name,
            format!("{:?}", adapter_info.backend),
            width,
            height,
            index_count,
            instance_count,
            gpu_ms
        );
        Ok(())
    })
}

#[allow(clippy::too_many_arguments)]
fn run_gen_3d(
    wgsl_path: &str,
    wg_x: u32,
    wg_y: u32,
    wg_z: u32,
    width: u32,
    height: u32,
    depth: u32,
    item_stride: usize,
    params_path: &str,
    out_path: &str,
) -> Result<(), String> {
    let source = validate_wgsl(wgsl_path)?;
    let total_bytes = (width as usize) * (height as usize) * (depth as usize) * item_stride;
    if total_bytes == 0 {
        return Err("3D volume size must be > 0".to_string());
    }
    let params_bytes = if params_path == "-" {
        None
    } else {
        Some(fs::read(params_path).map_err(|e| format!("Failed to read params {params_path}: {e}"))?)
    };

    pollster::block_on(async {
        let instance = wgpu::Instance::default();
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: None,
                force_fallback_adapter: false,
            })
            .await
            .map_err(|e| format!("{}: {e}", "No WebGPU/Metal adapter available"))?;
        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default())
            .await
            .map_err(|e| format!("request_device failed: {e}"))?;

        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some(wgsl_path),
            source: wgpu::ShaderSource::Wgsl(source.into()),
        });
        let pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("purwgsl-gen-3d"),
            layout: None,
            module: &shader,
            entry_point: Some("main"),
            compilation_options: Default::default(),
            cache: None,
        });

        let out_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("buf_out"),
            size: total_bytes as u64,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_SRC,
            mapped_at_creation: false,
        });
        let readback_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("readback-3d"),
            size: total_bytes as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let mut grid_raw = [0u8; 16];
        grid_raw[0..4].copy_from_slice(&width.to_le_bytes());
        grid_raw[4..8].copy_from_slice(&height.to_le_bytes());
        grid_raw[8..12].copy_from_slice(&depth.to_le_bytes());
        let grid_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("u_grid"),
            size: 16,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        queue.write_buffer(&grid_buf, 0, &grid_raw);

        let params_buf = params_bytes.as_ref().map(|bytes| {
            let b = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("u_params"),
                size: bytes.len() as u64,
                usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&b, 0, bytes);
            b
        });

        let bg = if let Some(ref pb) = params_buf {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bg-gen-3d"),
                layout: &pipeline.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: pb.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: out_buf.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 2, resource: grid_buf.as_entire_binding() },
                ],
            })
        } else {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bg-gen-3d"),
                layout: &pipeline.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: out_buf.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: grid_buf.as_entire_binding() },
                ],
            })
        };

        let _ = device.poll(wgpu::PollType::Wait);
        let t0 = Instant::now();
        let mut enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor { label: Some("gen3d-enc") });
        {
            let mut pass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor::default());
            pass.set_pipeline(&pipeline);
            pass.set_bind_group(0, &bg, &[]);
            pass.dispatch_workgroups(
                (width + wg_x - 1) / wg_x,
                (height + wg_y - 1) / wg_y,
                (depth + wg_z - 1) / wg_z,
            );
        }
        queue.submit(Some(enc.finish()));
        let _ = device.poll(wgpu::PollType::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        let mut cenc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor { label: Some("copy-gen3d") });
        cenc.copy_buffer_to_buffer(&out_buf, 0, &readback_buf, 0, total_bytes as u64);
        queue.submit(Some(cenc.finish()));

        let slice = readback_buf.slice(..);
        let (tx, rx) = std::sync::mpsc::channel();
        slice.map_async(wgpu::MapMode::Read, move |res| { let _ = tx.send(res); });
        let _ = device.poll(wgpu::PollType::Wait);
        rx.recv().map_err(|e| format!("recv failed: {e}"))?.map_err(|e| format!("map failed: {e:?}"))?;
        let data = slice.get_mapped_range();
        fs::write(out_path, &data).map_err(|e| format!("Failed to write {out_path}: {e}"))?;
        drop(data);
        readback_buf.unmap();

        println!(
            "{{\"adapter\":{:?},\"backend\":{:?},\"width\":{},\"height\":{},\"depth\":{},\"gpuMs\":{:.4}}}",
            adapter_info.name, format!("{:?}", adapter_info.backend), width, height, depth, gpu_ms
        );
        Ok(())
    })
}

#[allow(clippy::too_many_arguments)]
fn run_render_volumetric(
    clouds_wgsl_path: &str,
    width: u32,
    height: u32,
    vol_w: u32,
    vol_h: u32,
    vol_d: u32,
    vol_path: &str,
    params_bg_path: &str,
    rgba_out_path: &str,
    jet_spec: Option<(&str, &str, &str, u32, &str, &str, u64, &str, &str)>,
    base_mesh_spec: Option<(&str, &str, &str, &str, u64, &str, Option<(&str, u32, u32)>)>,
) -> Result<(), String> {
    let clouds_src = validate_wgsl(clouds_wgsl_path)?;
    let vol_bytes = fs::read(vol_path).map_err(|e| format!("Failed to read volume {vol_path}: {e}"))?;
    let params_bg_bytes = fs::read(params_bg_path).map_err(|e| format!("Failed to read params {params_bg_path}: {e}"))?;
    let inst_alpha_blend = base_mesh_spec.is_some();

    let base_loaded = match base_mesh_spec {
        Some((b_wgsl, b_p, b_v, b_i, b_stride, b_attrs, b_tex)) => {
            let src = validate_wgsl(b_wgsl)?;
            let pb = fs::read(b_p).map_err(|e| format!("Failed to read {b_p}: {e}"))?;
            let vb = fs::read(b_v).map_err(|e| format!("Failed to read {b_v}: {e}"))?;
            let ib = fs::read(b_i).map_err(|e| format!("Failed to read {b_i}: {e}"))?;
            let attrs = parse_attr_spec(b_attrs)?;
            let tex_loaded = match b_tex {
                Some((tp, tw, th)) => Some((fs::read(tp).map_err(|e| format!("Failed to read {tp}: {e}"))?, tw, th)),
                None => None,
            };
            Some((src, pb, vb, ib, b_stride, attrs, tex_loaded))
        }
        None => None,
    };

    let jet_loaded = match jet_spec {
        Some((j_wgsl, j_p, j_inst, j_cnt, j_v, j_i, j_stride, j_attrs, fg_p)) => {
            let src = validate_wgsl(j_wgsl)?;
            let pb = fs::read(j_p).map_err(|e| format!("Failed to read {j_p}: {e}"))?;
            let instb = fs::read(j_inst).map_err(|e| format!("Failed to read {j_inst}: {e}"))?;
            let vb = fs::read(j_v).map_err(|e| format!("Failed to read {j_v}: {e}"))?;
            let ib = fs::read(j_i).map_err(|e| format!("Failed to read {j_i}: {e}"))?;
            let attrs = parse_attr_spec(j_attrs)?;
            let fgb = fs::read(fg_p).map_err(|e| format!("Failed to read {fg_p}: {e}"))?;
            Some((src, pb, instb, j_cnt, vb, ib, j_stride, attrs, fgb))
        }
        None => None,
    };

    pollster::block_on(async {
        let instance = wgpu::Instance::default();
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: None,
                force_fallback_adapter: false,
            })
            .await
            .map_err(|e| format!("{}: {e}", "No WebGPU/Metal adapter available"))?;
        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default())
            .await
            .map_err(|e| format!("request_device failed: {e}"))?;

        let color_format = wgpu::TextureFormat::Rgba8Unorm;
        let depth_format = wgpu::TextureFormat::Depth24Plus;

        // Upload 3D Rgba8Unorm noise volume texture + linear repeat sampler
        let vol_tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("cloud-vol-3d"),
            size: wgpu::Extent3d { width: vol_w, height: vol_h, depth_or_array_layers: vol_d },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D3,
            format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
            view_formats: &[],
        });
        queue.write_texture(
            wgpu::TexelCopyTextureInfo {
                texture: &vol_tex,
                mip_level: 0,
                origin: wgpu::Origin3d::ZERO,
                aspect: wgpu::TextureAspect::All,
            },
            &vol_bytes,
            wgpu::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(vol_w * 4),
                rows_per_image: Some(vol_h),
            },
            wgpu::Extent3d { width: vol_w, height: vol_h, depth_or_array_layers: vol_d },
        );
        let vol_view = vol_tex.create_view(&wgpu::TextureViewDescriptor::default());
        let sampler = device.create_sampler(&wgpu::SamplerDescriptor {
            label: Some("cloud-sampler"),
            address_mode_u: wgpu::AddressMode::Repeat,
            address_mode_v: wgpu::AddressMode::Repeat,
            address_mode_w: wgpu::AddressMode::Repeat,
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            mipmap_filter: wgpu::FilterMode::Nearest,
            ..Default::default()
        });

        let clouds_mod = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some(clouds_wgsl_path),
            source: wgpu::ShaderSource::Wgsl(clouds_src.into()),
        });
        let bg_pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("clouds-bg-pipe"),
            layout: None,
            vertex: wgpu::VertexState { module: &clouds_mod, entry_point: Some("vs_main"), compilation_options: Default::default(), buffers: &[] },
            fragment: Some(wgpu::FragmentState {
                module: &clouds_mod,
                entry_point: Some("fs_main"),
                compilation_options: Default::default(),
                targets: &[Some(wgpu::ColorTargetState { format: color_format, blend: None, write_mask: wgpu::ColorWrites::ALL })],
            }),
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: Some(wgpu::DepthStencilState {
                format: depth_format,
                depth_write_enabled: false,
                depth_compare: wgpu::CompareFunction::Always,
                stencil: wgpu::StencilState::default(),
                bias: wgpu::DepthBiasState::default(),
            }),
            multisample: wgpu::MultisampleState::default(),
            multiview: None,
            cache: None,
        });
        let fg_pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("clouds-fg-pipe"),
            layout: None,
            vertex: wgpu::VertexState { module: &clouds_mod, entry_point: Some("vs_main"), compilation_options: Default::default(), buffers: &[] },
            fragment: Some(wgpu::FragmentState {
                module: &clouds_mod,
                entry_point: Some("fs_main"),
                compilation_options: Default::default(),
                targets: &[Some(wgpu::ColorTargetState {
                    format: color_format,
                    blend: Some(wgpu::BlendState {
                        color: wgpu::BlendComponent {
                            src_factor: wgpu::BlendFactor::One,
                            dst_factor: wgpu::BlendFactor::OneMinusSrcAlpha,
                            operation: wgpu::BlendOperation::Add,
                        },
                        alpha: wgpu::BlendComponent {
                            src_factor: wgpu::BlendFactor::One,
                            dst_factor: wgpu::BlendFactor::OneMinusSrcAlpha,
                            operation: wgpu::BlendOperation::Add,
                        },
                    }),
                    write_mask: wgpu::ColorWrites::ALL,
                })],
            }),
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: Some(wgpu::DepthStencilState {
                format: depth_format,
                depth_write_enabled: false,
                depth_compare: wgpu::CompareFunction::Always,
                stencil: wgpu::StencilState::default(),
                bias: wgpu::DepthBiasState::default(),
            }),
            multisample: wgpu::MultisampleState::default(),
            multiview: None,
            cache: None,
        });

        let bg_pbuf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("u_params_bg"),
            size: params_bg_bytes.len() as u64,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        queue.write_buffer(&bg_pbuf, 0, &params_bg_bytes);
        let bg_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("bg-clouds-bg"),
            layout: &bg_pipeline.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: bg_pbuf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&vol_view) },
                wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::Sampler(&sampler) },
            ],
        });

        let base_gpu = base_loaded.as_ref().map(|(src, pb, vb, ib, stride, attrs, tex_loaded)| {
            let bm = device.create_shader_module(wgpu::ShaderModuleDescriptor {
                label: Some("base-mesh-shader"),
                source: wgpu::ShaderSource::Wgsl(src.as_str().into()),
            });
            let bp = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some("base-mesh-pipeline"),
                layout: None,
                vertex: wgpu::VertexState {
                    module: &bm,
                    entry_point: Some("vs_main"),
                    compilation_options: Default::default(),
                    buffers: &[wgpu::VertexBufferLayout {
                        array_stride: *stride,
                        step_mode: wgpu::VertexStepMode::Vertex,
                        attributes: attrs,
                    }],
                },
                fragment: Some(wgpu::FragmentState {
                    module: &bm,
                    entry_point: Some("fs_main"),
                    compilation_options: Default::default(),
                    targets: &[Some(wgpu::ColorTargetState { format: color_format, blend: None, write_mask: wgpu::ColorWrites::ALL })],
                }),
                primitive: wgpu::PrimitiveState { topology: wgpu::PrimitiveTopology::TriangleList, cull_mode: None, ..Default::default() },
                depth_stencil: Some(wgpu::DepthStencilState {
                    format: depth_format,
                    depth_write_enabled: true,
                    depth_compare: wgpu::CompareFunction::Less,
                    stencil: wgpu::StencilState::default(),
                    bias: wgpu::DepthBiasState::default(),
                }),
                multisample: wgpu::MultisampleState::default(),
                multiview: None,
                cache: None,
            });
            let b_pbuf = device.create_buffer(&wgpu::BufferDescriptor { label: Some("base-p"), size: pb.len() as u64, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
            queue.write_buffer(&b_pbuf, 0, pb);
            let b_bg = if let Some((ref tbytes, tw, th)) = tex_loaded {
                let tex2d = device.create_texture(&wgpu::TextureDescriptor {
                    label: Some("base-atlas-2d"),
                    size: wgpu::Extent3d { width: *tw, height: *th, depth_or_array_layers: 1 },
                    mip_level_count: 1,
                    sample_count: 1,
                    dimension: wgpu::TextureDimension::D2,
                    format: wgpu::TextureFormat::Rgba8Unorm,
                    usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
                    view_formats: &[],
                });
                queue.write_texture(
                    wgpu::TexelCopyTextureInfo { texture: &tex2d, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
                    tbytes,
                    wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(*tw * 4), rows_per_image: Some(*th) },
                    wgpu::Extent3d { width: *tw, height: *th, depth_or_array_layers: 1 },
                );
                let tv2d = tex2d.create_view(&wgpu::TextureViewDescriptor::default());
                let smp2d = device.create_sampler(&wgpu::SamplerDescriptor {
                    label: Some("base-smp-2d"),
                    address_mode_u: wgpu::AddressMode::ClampToEdge,
                    address_mode_v: wgpu::AddressMode::ClampToEdge,
                    mag_filter: wgpu::FilterMode::Linear,
                    min_filter: wgpu::FilterMode::Linear,
                    ..Default::default()
                });
                device.create_bind_group(&wgpu::BindGroupDescriptor {
                    label: Some("base-bg-tex"),
                    layout: &bp.get_bind_group_layout(0),
                    entries: &[
                        wgpu::BindGroupEntry { binding: 0, resource: b_pbuf.as_entire_binding() },
                        wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&tv2d) },
                        wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::Sampler(&smp2d) },
                    ],
                })
            } else {
                device.create_bind_group(&wgpu::BindGroupDescriptor {
                    label: Some("base-bg"),
                    layout: &bp.get_bind_group_layout(0),
                    entries: &[wgpu::BindGroupEntry { binding: 0, resource: b_pbuf.as_entire_binding() }],
                })
            };
            let b_vb = device.create_buffer(&wgpu::BufferDescriptor { label: Some("base-vb"), size: vb.len() as u64, usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
            queue.write_buffer(&b_vb, 0, vb);
            let b_ib = device.create_buffer(&wgpu::BufferDescriptor { label: Some("base-ib"), size: ib.len() as u64, usage: wgpu::BufferUsages::INDEX | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
            queue.write_buffer(&b_ib, 0, ib);
            (bp, b_bg, b_vb, b_ib, (ib.len() / 4) as u32)
        });

        let jet_gpu = jet_loaded.as_ref().map(|(src, pb, instb, j_cnt, vb, ib, stride, attrs, fgb)| {
            let jm = device.create_shader_module(wgpu::ShaderModuleDescriptor {
                label: Some("jet-shader"),
                source: wgpu::ShaderSource::Wgsl(src.as_str().into()),
            });
            let inst_blend = if inst_alpha_blend {
                Some(wgpu::BlendState::ALPHA_BLENDING)
            } else {
                None
            };
            let jp = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some("jet-pipeline"),
                layout: None,
                vertex: wgpu::VertexState {
                    module: &jm,
                    entry_point: Some("vs_main"),
                    compilation_options: Default::default(),
                    buffers: &[wgpu::VertexBufferLayout {
                        array_stride: *stride,
                        step_mode: wgpu::VertexStepMode::Vertex,
                        attributes: attrs,
                    }],
                },
                fragment: Some(wgpu::FragmentState {
                    module: &jm,
                    entry_point: Some("fs_main"),
                    compilation_options: Default::default(),
                    targets: &[Some(wgpu::ColorTargetState { format: color_format, blend: inst_blend, write_mask: wgpu::ColorWrites::ALL })],
                }),
                primitive: wgpu::PrimitiveState { topology: wgpu::PrimitiveTopology::TriangleList, cull_mode: None, ..Default::default() },
                depth_stencil: Some(wgpu::DepthStencilState {
                    format: depth_format,
                    depth_write_enabled: !inst_alpha_blend,
                    depth_compare: wgpu::CompareFunction::Less,
                    stencil: wgpu::StencilState::default(),
                    bias: wgpu::DepthBiasState::default(),
                }),
                multisample: wgpu::MultisampleState::default(),
                multiview: None,
                cache: None,
            });
            let j_pbuf = device.create_buffer(&wgpu::BufferDescriptor { label: Some("jet-p"), size: pb.len() as u64, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
            queue.write_buffer(&j_pbuf, 0, pb);
            let j_ibuf_inst = device.create_buffer(&wgpu::BufferDescriptor { label: Some("jet-inst"), size: instb.len() as u64, usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
            queue.write_buffer(&j_ibuf_inst, 0, instb);
            let j_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("jet-bg"),
                layout: &jp.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: j_pbuf.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: j_ibuf_inst.as_entire_binding() },
                ],
            });
            let j_vb = device.create_buffer(&wgpu::BufferDescriptor { label: Some("jet-vb"), size: vb.len() as u64, usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
            queue.write_buffer(&j_vb, 0, vb);
            let j_ib = device.create_buffer(&wgpu::BufferDescriptor { label: Some("jet-ib"), size: ib.len() as u64, usage: wgpu::BufferUsages::INDEX | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
            queue.write_buffer(&j_ib, 0, ib);
            let fg_pbuf = device.create_buffer(&wgpu::BufferDescriptor { label: Some("u_params_fg"), size: fgb.len() as u64, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
            queue.write_buffer(&fg_pbuf, 0, fgb);
            let fg_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bg-clouds-fg"),
                layout: &fg_pipeline.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: fg_pbuf.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&vol_view) },
                    wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::Sampler(&sampler) },
                ],
            });
            (jp, j_bg, j_vb, j_ib, (ib.len() / 4) as u32, *j_cnt, fg_group)
        });

        let texture = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("vol-color"),
            size: wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: color_format,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
        });
        let tex_view = texture.create_view(&wgpu::TextureViewDescriptor::default());
        let depth_tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("vol-depth"),
            size: wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: depth_format,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
            view_formats: &[],
        });
        let depth_view = depth_tex.create_view(&wgpu::TextureViewDescriptor::default());

        let unpadded_row = width * 4;
        let align = wgpu::COPY_BYTES_PER_ROW_ALIGNMENT;
        let padded_row = ((unpadded_row + align - 1) / align) * align;
        let readback_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("readback-vol"),
            size: (padded_row * height) as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let _ = device.poll(wgpu::PollType::Wait);
        let t0 = Instant::now();
        let mut enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor { label: Some("vol-enc") });
        {
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("vol-pass"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &tex_view,
                    resolve_target: None,
                    ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store },
                })],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                    view: &depth_view,
                    depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Store }),
                    stencil_ops: None,
                }),
                occlusion_query_set: None,
                timestamp_writes: None,
            });
            pass.set_pipeline(&bg_pipeline);
            pass.set_bind_group(0, &bg_group, &[]);
            pass.draw(0..3, 0..1);
            if let Some((ref bp, ref b_bg, ref b_vb, ref b_ib, b_idx_cnt)) = base_gpu {
                pass.set_pipeline(bp);
                pass.set_bind_group(0, b_bg, &[]);
                pass.set_vertex_buffer(0, b_vb.slice(..));
                pass.set_index_buffer(b_ib.slice(..), wgpu::IndexFormat::Uint32);
                pass.draw_indexed(0..b_idx_cnt, 0, 0..1);
            }
            if let Some((ref jp, ref j_bg, ref j_vb, ref j_ib, idx_cnt, inst_cnt, ref fg_group)) = jet_gpu {
                pass.set_pipeline(jp);
                pass.set_bind_group(0, j_bg, &[]);
                pass.set_vertex_buffer(0, j_vb.slice(..));
                pass.set_index_buffer(j_ib.slice(..), wgpu::IndexFormat::Uint32);
                pass.draw_indexed(0..idx_cnt, 0, 0..inst_cnt);

                pass.set_pipeline(&fg_pipeline);
                pass.set_bind_group(0, fg_group, &[]);
                pass.draw(0..3, 0..1);
            }
        }
        queue.submit(Some(enc.finish()));
        let _ = device.poll(wgpu::PollType::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        let mut cenc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor { label: Some("copy-vol") });
        cenc.copy_texture_to_buffer(
            wgpu::TexelCopyTextureInfo { texture: &texture, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
            wgpu::TexelCopyBufferInfo {
                buffer: &readback_buf,
                layout: wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(padded_row), rows_per_image: Some(height) },
            },
            wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
        );
        queue.submit(Some(cenc.finish()));

        let slice = readback_buf.slice(..);
        let (tx, rx) = std::sync::mpsc::channel();
        slice.map_async(wgpu::MapMode::Read, move |res| { let _ = tx.send(res); });
        let _ = device.poll(wgpu::PollType::Wait);
        rx.recv().map_err(|e| format!("recv failed: {e}"))?.map_err(|e| format!("map failed: {e:?}"))?;
        let mapped = slice.get_mapped_range();
        let mut tight = Vec::with_capacity((unpadded_row * height) as usize);
        for row in 0..height as usize {
            let start = row * padded_row as usize;
            tight.extend_from_slice(&mapped[start..start + unpadded_row as usize]);
        }
        fs::write(rgba_out_path, &tight).map_err(|e| format!("Failed to write {rgba_out_path}: {e}"))?;
        drop(mapped);
        readback_buf.unmap();

        println!(
            "{{\"adapter\":{:?},\"backend\":{:?},\"width\":{},\"height\":{},\"gpuMs\":{:.4}}}",
            adapter_info.name, format!("{:?}", adapter_info.backend), width, height, gpu_ms
        );
        Ok(())
    })
}

#[allow(clippy::too_many_arguments)]
fn run_render_shadowed(
    width: u32,
    height: u32,
    params_path: &str,
    sky_wgsl: &str,
    shadow_world_wgsl: &str,
    shadow_actor_wgsl: &str,
    world_wgsl: &str,
    actor_wgsl: &str,
    atlas_path: &str,
    atlas_w: u32,
    atlas_h: u32,
    world_v_path: &str,
    world_i_path: &str,
    vertex_stride: u64,
    attr_spec: &str,
    rgba_out_path: &str,
    actor_groups: &[(&str, &str, &str, u32)],
    hero_opt: Option<(&str, &str, &str, u32, u32, &str, &str, u64, &str, &str)>,
    grass_opt: Option<(&str, &str, &str, u64, &str, &str, u32)>,
    post_opt: Option<(&str, &str, &str, &str, &str, &str, &str, &str, &str)>,
) -> Result<(), String> {
    let sky_src = validate_wgsl(sky_wgsl)?;
    let sh_world_src = validate_wgsl(shadow_world_wgsl)?;
    let sh_actor_src = validate_wgsl(shadow_actor_wgsl)?;
    let world_src = validate_wgsl(world_wgsl)?;
    let actor_src = validate_wgsl(actor_wgsl)?;

    let params_bytes = fs::read(params_path).map_err(|e| format!("Failed to read params: {e}"))?;
    let atlas_bytes = fs::read(atlas_path).map_err(|e| format!("Failed to read atlas: {e}"))?;
    let world_v_bytes = fs::read(world_v_path).map_err(|e| format!("Failed to read world verts: {e}"))?;
    let world_i_bytes = fs::read(world_i_path).map_err(|e| format!("Failed to read world idx: {e}"))?;
    let world_i_count = (world_i_bytes.len() / 4) as u32;

    let mut parsed_attrs = Vec::new();
    for entry in attr_spec.split(',').filter(|s| !s.is_empty()) {
        let parts: Vec<&str> = entry.split(':').collect();
        if parts.len() != 3 {
            return Err(format!("Bad vertex attribute spec: {entry}"));
        }
        let shader_location: u32 = parts[0].parse().map_err(|_| format!("Bad loc: {}", parts[0]))?;
        let offset: u64 = parts[1].parse().map_err(|_| format!("Bad offset: {}", parts[1]))?;
        let format = parse_vertex_format(parts[2])?;
        parsed_attrs.push(wgpu::VertexAttribute { format, offset, shader_location });
    }

    let mut groups_data = Vec::new();
    for (vp, ip, instp, cnt) in actor_groups {
        let vb = fs::read(vp).map_err(|e| format!("Failed to read actor verts {vp}: {e}"))?;
        let ib = fs::read(ip).map_err(|e| format!("Failed to read actor idx {ip}: {e}"))?;
        let instb = fs::read(instp).map_err(|e| format!("Failed to read actor inst {instp}: {e}"))?;
        groups_data.push((vb, ib, instb, *cnt));
    }

    pollster::block_on(async {
        let instance = wgpu::Instance::default();
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: None,
                force_fallback_adapter: false,
            })
            .await
            .map_err(|e| format!("{}: {e}", "No WebGPU/Metal adapter available"))?;
        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default())
            .await
            .map_err(|e| format!("request_device failed: {e}"))?;

        let make_mod = |label, src: String| {
            device.create_shader_module(wgpu::ShaderModuleDescriptor {
                label: Some(label),
                source: wgpu::ShaderSource::Wgsl(src.into()),
            })
        };
        let sky_mod = make_mod("sw-sky", sky_src);
        let sh_world_mod = make_mod("sw-sh-world", sh_world_src);
        let sh_actor_mod = make_mod("sw-sh-actor", sh_actor_src);
        let world_mod = make_mod("sw-world", world_src);
        let actor_mod = make_mod("sw-actor", actor_src);

        let vbuf_layout = wgpu::VertexBufferLayout {
            array_stride: vertex_stride,
            step_mode: wgpu::VertexStepMode::Vertex,
            attributes: &parsed_attrs,
        };
        let depth_state = Some(wgpu::DepthStencilState {
            format: wgpu::TextureFormat::Depth24Plus,
            depth_write_enabled: true,
            depth_compare: wgpu::CompareFunction::LessEqual,
            stencil: wgpu::StencilState::default(),
            bias: wgpu::DepthBiasState::default(),
        });
        let shadow_color_target = [Some(wgpu::ColorTargetState {
            format: wgpu::TextureFormat::Rgba8Unorm,
            blend: Some(wgpu::BlendState::REPLACE),
            write_mask: wgpu::ColorWrites::ALL,
        })];
        let main_fmt = if post_opt.is_some() { wgpu::TextureFormat::Rgba16Float } else { wgpu::TextureFormat::Rgba8Unorm };
        let main_color_target = [Some(wgpu::ColorTargetState {
            format: main_fmt,
            blend: Some(wgpu::BlendState::REPLACE),
            write_mask: wgpu::ColorWrites::ALL,
        })];

        let sky_pipe = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("sw-sky-pipe"),
            layout: None,
            vertex: wgpu::VertexState {
                module: &sky_mod,
                entry_point: Some("vs_main"),
                buffers: &[],
                compilation_options: Default::default(),
            },
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: Some(wgpu::DepthStencilState {
                format: wgpu::TextureFormat::Depth24Plus,
                depth_write_enabled: false,
                depth_compare: wgpu::CompareFunction::Always,
                stencil: wgpu::StencilState::default(),
                bias: wgpu::DepthBiasState::default(),
            }),
            multisample: wgpu::MultisampleState::default(),
            fragment: Some(wgpu::FragmentState {
                module: &sky_mod,
                entry_point: Some("fs_main"),
                targets: &main_color_target,
                compilation_options: Default::default(),
            }),
            multiview: None,
            cache: None,
        });

        let make_mesh_pipe = |label, module: &wgpu::ShaderModule, cull: Option<wgpu::Face>, target: &[Option<wgpu::ColorTargetState>]| {
            device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some(label),
                layout: None,
                vertex: wgpu::VertexState {
                    module,
                    entry_point: Some("vs_main"),
                    buffers: std::slice::from_ref(&vbuf_layout),
                    compilation_options: Default::default(),
                },
                primitive: wgpu::PrimitiveState {
                    topology: wgpu::PrimitiveTopology::TriangleList,
                    cull_mode: cull,
                    front_face: wgpu::FrontFace::Ccw,
                    ..Default::default()
                },
                depth_stencil: depth_state.clone(),
                multisample: wgpu::MultisampleState::default(),
                fragment: Some(wgpu::FragmentState {
                    module,
                    entry_point: Some("fs_main"),
                    targets: target,
                    compilation_options: Default::default(),
                }),
                multiview: None,
                cache: None,
            })
        };
        let sh_world_pipe = make_mesh_pipe("sw-sh-world-pipe", &sh_world_mod, None, &shadow_color_target);
        let sh_actor_pipe = make_mesh_pipe("sw-sh-actor-pipe", &sh_actor_mod, None, &shadow_color_target);
        let world_pipe = make_mesh_pipe("sw-world-pipe", &world_mod, None, &main_color_target);
        let actor_pipe = make_mesh_pipe("sw-actor-pipe", &actor_mod, None, &main_color_target);

        let pbuf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("u_params"),
            size: params_bytes.len() as u64,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        queue.write_buffer(&pbuf, 0, &params_bytes);

        let world_vb = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("world-vb"),
            size: world_v_bytes.len() as u64,
            usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        queue.write_buffer(&world_vb, 0, &world_v_bytes);
        let world_ib = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("world-ib"),
            size: world_i_bytes.len() as u64,
            usage: wgpu::BufferUsages::INDEX | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        queue.write_buffer(&world_ib, 0, &world_i_bytes);

        let atlas_tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("atlas-2d"),
            size: wgpu::Extent3d { width: atlas_w, height: atlas_h, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
            view_formats: &[],
        });
        queue.write_texture(
            wgpu::TexelCopyTextureInfo { texture: &atlas_tex, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
            &atlas_bytes,
            wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(atlas_w * 4), rows_per_image: Some(atlas_h) },
            wgpu::Extent3d { width: atlas_w, height: atlas_h, depth_or_array_layers: 1 },
        );
        let atlas_view = atlas_tex.create_view(&wgpu::TextureViewDescriptor::default());

        // Real-time 1024x1024 shadow map color + depth target!
        let shadow_size = 1024u32;
        let shadow_tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("shadow-rgba"),
            size: wgpu::Extent3d { width: shadow_size, height: shadow_size, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING,
            view_formats: &[],
        });
        let shadow_view = shadow_tex.create_view(&wgpu::TextureViewDescriptor::default());
        let shadow_depth = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("shadow-depth"),
            size: wgpu::Extent3d { width: shadow_size, height: shadow_size, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Depth24Plus,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
            view_formats: &[],
        });
        let shadow_depth_view = shadow_depth.create_view(&wgpu::TextureViewDescriptor::default());

        let smp = device.create_sampler(&wgpu::SamplerDescriptor {
            label: Some("sw-smp"),
            address_mode_u: wgpu::AddressMode::ClampToEdge,
            address_mode_v: wgpu::AddressMode::ClampToEdge,
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            ..Default::default()
        });

        let color_tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("main-color"),
            size: wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
        });
        let color_view = color_tex.create_view(&wgpu::TextureViewDescriptor::default());
        let main_depth = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("main-depth"),
            size: wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Depth24Plus,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
            view_formats: &[],
        });
        let main_depth_view = main_depth.create_view(&wgpu::TextureViewDescriptor::default());

        let sky_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("sky-bg"),
            layout: &sky_pipe.get_bind_group_layout(0),
            entries: &[wgpu::BindGroupEntry { binding: 0, resource: pbuf.as_entire_binding() }],
        });
        let sh_world_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("sh-world-bg"),
            layout: &sh_world_pipe.get_bind_group_layout(0),
            entries: &[wgpu::BindGroupEntry { binding: 0, resource: pbuf.as_entire_binding() }],
        });
        let world_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("world-bg"),
            layout: &world_pipe.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: pbuf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&atlas_view) },
                wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&shadow_view) },
                wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::Sampler(&smp) },
            ],
        });

        let mut actor_gpu_groups = Vec::new();
        for (vb_bytes, ib_bytes, inst_bytes, cnt) in &groups_data {
            let vb = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("actor-vb"),
                size: vb_bytes.len() as u64,
                usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&vb, 0, vb_bytes);
            let ib = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("actor-ib"),
                size: ib_bytes.len() as u64,
                usage: wgpu::BufferUsages::INDEX | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&ib, 0, ib_bytes);
            let inst_buf = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("actor-inst"),
                size: inst_bytes.len() as u64,
                usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&inst_buf, 0, inst_bytes);
            let sh_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("sh-actor-bg"),
                layout: &sh_actor_pipe.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: pbuf.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: inst_buf.as_entire_binding() },
                ],
            });
            let bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("actor-bg"),
                layout: &actor_pipe.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: pbuf.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: inst_buf.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&atlas_view) },
                    wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::TextureView(&shadow_view) },
                    wgpu::BindGroupEntry { binding: 4, resource: wgpu::BindingResource::Sampler(&smp) },
                ],
            });
            actor_gpu_groups.push((vb, ib, (ib_bytes.len() / 4) as u32, *cnt, sh_bg, bg));
        }

        // Optional 14-bone GPU-skinned Hero pass (separate VertexLayout + dedicated 1024px PBR atlas!)
        let hero_gpu = if let Some((h_sh_wgsl, h_wgsl, h_tex_p, h_tw, h_th, h_vp, h_ip, h_stride, h_attr_s, h_bones_p)) = hero_opt {
            let h_sh_src = validate_wgsl(h_sh_wgsl)?;
            let h_src = validate_wgsl(h_wgsl)?;
            let h_tex_bytes = fs::read(h_tex_p).map_err(|e| format!("Failed to read hero tex: {e}"))?;
            let h_vb_bytes = fs::read(h_vp).map_err(|e| format!("Failed to read hero vb: {e}"))?;
            let h_ib_bytes = fs::read(h_ip).map_err(|e| format!("Failed to read hero ib: {e}"))?;
            let h_bones_bytes = fs::read(h_bones_p).map_err(|e| format!("Failed to read hero bones: {e}"))?;
            let mut h_attrs = Vec::new();
            for entry in h_attr_s.split(',').filter(|s| !s.is_empty()) {
                let parts: Vec<&str> = entry.split(':').collect();
                let shader_location: u32 = parts[0].parse().map_err(|_| format!("Bad hloc: {}", parts[0]))?;
                let offset: u64 = parts[1].parse().map_err(|_| format!("Bad hoff: {}", parts[1]))?;
                let format = parse_vertex_format(parts[2])?;
                h_attrs.push(wgpu::VertexAttribute { format, offset, shader_location });
            }
            let h_vlayout = wgpu::VertexBufferLayout {
                array_stride: h_stride,
                step_mode: wgpu::VertexStepMode::Vertex,
                attributes: &h_attrs,
            };
            let h_sh_mod = make_mod("sw-sh-hero", h_sh_src);
            let h_mod = make_mod("sw-hero", h_src);
            let make_h_pipe = |label, module: &wgpu::ShaderModule, target: &[Option<wgpu::ColorTargetState>]| {
                device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                    label: Some(label),
                    layout: None,
                    vertex: wgpu::VertexState {
                        module,
                        entry_point: Some("vs_main"),
                        buffers: std::slice::from_ref(&h_vlayout),
                        compilation_options: Default::default(),
                    },
                    primitive: wgpu::PrimitiveState {
                        topology: wgpu::PrimitiveTopology::TriangleList,
                        cull_mode: None,
                        front_face: wgpu::FrontFace::Ccw,
                        ..Default::default()
                    },
                    depth_stencil: depth_state.clone(),
                    multisample: wgpu::MultisampleState::default(),
                    fragment: Some(wgpu::FragmentState {
                        module,
                        entry_point: Some("fs_main"),
                        targets: target,
                        compilation_options: Default::default(),
                    }),
                    multiview: None,
                    cache: None,
                })
            };
            let sh_hero_pipe = make_h_pipe("sw-sh-hero-pipe", &h_sh_mod, &shadow_color_target);
            let hero_pipe = make_h_pipe("sw-hero-pipe", &h_mod, &main_color_target);
            let h_vb = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("hero-vb"), size: h_vb_bytes.len() as u64,
                usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false,
            });
            queue.write_buffer(&h_vb, 0, &h_vb_bytes);
            let h_ib = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("hero-ib"), size: h_ib_bytes.len() as u64,
                usage: wgpu::BufferUsages::INDEX | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false,
            });
            queue.write_buffer(&h_ib, 0, &h_ib_bytes);
            let h_bones = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("hero-bones"), size: h_bones_bytes.len() as u64,
                usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false,
            });
            queue.write_buffer(&h_bones, 0, &h_bones_bytes);
            let h_tex = device.create_texture(&wgpu::TextureDescriptor {
                label: Some("hero-tex-2d"),
                size: wgpu::Extent3d { width: h_tw, height: h_th, depth_or_array_layers: 1 },
                mip_level_count: 1, sample_count: 1,
                dimension: wgpu::TextureDimension::D2,
                format: wgpu::TextureFormat::Rgba8Unorm,
                usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
                view_formats: &[],
            });
            queue.write_texture(
                wgpu::TexelCopyTextureInfo { texture: &h_tex, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
                &h_tex_bytes,
                wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(h_tw * 4), rows_per_image: Some(h_th) },
                wgpu::Extent3d { width: h_tw, height: h_th, depth_or_array_layers: 1 },
            );
            let h_tex_view = h_tex.create_view(&wgpu::TextureViewDescriptor::default());
            let sh_hero_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("sh-hero-bg"),
                layout: &sh_hero_pipe.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: pbuf.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: h_bones.as_entire_binding() },
                ],
            });
            let hero_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("hero-bg"),
                layout: &hero_pipe.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: pbuf.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: h_bones.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&h_tex_view) },
                    wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::TextureView(&shadow_view) },
                    wgpu::BindGroupEntry { binding: 4, resource: wgpu::BindingResource::Sampler(&smp) },
                ],
            });
            Some((sh_hero_pipe, hero_pipe, sh_hero_bg, hero_bg, h_vb, h_ib, (h_ib_bytes.len() / 4) as u32))
        } else {
            None
        };

        // Optional GPU-instanced interactive 3D meadow grass pass
        let grass_gpu = if let Some((g_wgsl, g_vp, g_ip, g_stride, g_attr_s, g_inst_p, g_cnt)) = grass_opt {
            let g_src = validate_wgsl(g_wgsl)?;
            let g_vb_bytes = fs::read(g_vp).map_err(|e| format!("Failed to read grass vb: {e}"))?;
            let g_ib_bytes = fs::read(g_ip).map_err(|e| format!("Failed to read grass ib: {e}"))?;
            let g_inst_bytes = fs::read(g_inst_p).map_err(|e| format!("Failed to read grass inst: {e}"))?;
            let mut g_attrs = Vec::new();
            for entry in g_attr_s.split(',').filter(|s| !s.is_empty()) {
                let parts: Vec<&str> = entry.split(':').collect();
                let shader_location: u32 = parts[0].parse().map_err(|_| format!("Bad gloc: {}", parts[0]))?;
                let offset: u64 = parts[1].parse().map_err(|_| format!("Bad goff: {}", parts[1]))?;
                let format = parse_vertex_format(parts[2])?;
                g_attrs.push(wgpu::VertexAttribute { format, offset, shader_location });
            }
            let g_vlayout = wgpu::VertexBufferLayout {
                array_stride: g_stride,
                step_mode: wgpu::VertexStepMode::Vertex,
                attributes: &g_attrs,
            };
            let g_mod = make_mod("sw-grass", g_src);
            let grass_pipe = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some("sw-grass-pipe"),
                layout: None,
                vertex: wgpu::VertexState {
                    module: &g_mod,
                    entry_point: Some("vs_main"),
                    buffers: std::slice::from_ref(&g_vlayout),
                    compilation_options: Default::default(),
                },
                primitive: wgpu::PrimitiveState {
                    topology: wgpu::PrimitiveTopology::TriangleList,
                    cull_mode: None,
                    front_face: wgpu::FrontFace::Ccw,
                    ..Default::default()
                },
                depth_stencil: depth_state.clone(),
                multisample: wgpu::MultisampleState::default(),
                fragment: Some(wgpu::FragmentState {
                    module: &g_mod,
                    entry_point: Some("fs_main"),
                    targets: &main_color_target,
                    compilation_options: Default::default(),
                }),
                multiview: None,
                cache: None,
            });
            let g_vb = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("grass-vb"), size: g_vb_bytes.len() as u64,
                usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false,
            });
            queue.write_buffer(&g_vb, 0, &g_vb_bytes);
            let g_ib = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("grass-ib"), size: g_ib_bytes.len() as u64,
                usage: wgpu::BufferUsages::INDEX | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false,
            });
            queue.write_buffer(&g_ib, 0, &g_ib_bytes);
            let g_inst = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("grass-inst"), size: g_inst_bytes.len() as u64,
                usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false,
            });
            queue.write_buffer(&g_inst, 0, &g_inst_bytes);
            let grass_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("grass-bg"),
                layout: &grass_pipe.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: pbuf.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: g_inst.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&shadow_view) },
                    wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::Sampler(&smp) },
                ],
            });
            Some((grass_pipe, grass_bg, g_vb, g_ib, (g_ib_bytes.len() / 4) as u32, g_cnt))
        } else {
            None
        };

        // Optional Switch Cinema HDR Post-Processing pipeline (Rgba16Float scene -> Bloom Extract -> 4x Blur -> Bokeh DoF + God Rays + ACES!)
        let post_gpu = if let Some((ext_wgsl, blur_wgsl, post_wgsl, p_ext, p_h1, p_v1, p_h2, p_v2, p_comp)) = post_opt {
            let ext_mod = make_mod("sw-bloom-ext", validate_wgsl(ext_wgsl)?);
            let blur_mod = make_mod("sw-bloom-blur", validate_wgsl(blur_wgsl)?);
            let post_mod = make_mod("sw-post", validate_wgsl(post_wgsl)?);
            let hdr_target = [Some(wgpu::ColorTargetState {
                format: wgpu::TextureFormat::Rgba16Float,
                blend: Some(wgpu::BlendState::REPLACE),
                write_mask: wgpu::ColorWrites::ALL,
            })];
            let mk_fs_pipe = |label, module: &wgpu::ShaderModule, target: &[Option<wgpu::ColorTargetState>]| {
                device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                    label: Some(label),
                    layout: None,
                    vertex: wgpu::VertexState { module, entry_point: Some("vs_main"), buffers: &[], compilation_options: Default::default() },
                    primitive: wgpu::PrimitiveState::default(),
                    depth_stencil: None,
                    multisample: wgpu::MultisampleState::default(),
                    fragment: Some(wgpu::FragmentState { module, entry_point: Some("fs_main"), targets: target, compilation_options: Default::default() }),
                    multiview: None,
                    cache: None,
                })
            };
            let ext_pipe = mk_fs_pipe("sw-ext-pipe", &ext_mod, &hdr_target);
            let blur_pipe = mk_fs_pipe("sw-blur-pipe", &blur_mod, &hdr_target);
            let post_pipe = mk_fs_pipe("sw-post-pipe", &post_mod, &shadow_color_target);

            let bw = (width / 4).max(1);
            let bh = (height / 4).max(1);
            let mk_hdr_tex = |label, tw, th| device.create_texture(&wgpu::TextureDescriptor {
                label: Some(label),
                size: wgpu::Extent3d { width: tw, height: th, depth_or_array_layers: 1 },
                mip_level_count: 1, sample_count: 1,
                dimension: wgpu::TextureDimension::D2,
                format: wgpu::TextureFormat::Rgba16Float,
                usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING,
                view_formats: &[],
            });
            let hdr_tex = mk_hdr_tex("sw-scene-hdr", width, height);
            let bloom_a = mk_hdr_tex("sw-bloom-a", bw, bh);
            let bloom_b = mk_hdr_tex("sw-bloom-b", bw, bh);
            let hdr_view = hdr_tex.create_view(&wgpu::TextureViewDescriptor::default());
            let ba_view = bloom_a.create_view(&wgpu::TextureViewDescriptor::default());
            let bb_view = bloom_b.create_view(&wgpu::TextureViewDescriptor::default());

            let mk_ubuf = |path: &str| -> Result<wgpu::Buffer, String> {
                let bytes = fs::read(path).map_err(|e| format!("Failed to read post params {path}: {e}"))?;
                let b = device.create_buffer(&wgpu::BufferDescriptor {
                    label: Some("post-ubuf"), size: bytes.len() as u64,
                    usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false,
                });
                queue.write_buffer(&b, 0, &bytes);
                Ok(b)
            };
            let u_ext = mk_ubuf(p_ext)?;
            let u_h1 = mk_ubuf(p_h1)?;
            let u_v1 = mk_ubuf(p_v1)?;
            let u_h2 = mk_ubuf(p_h2)?;
            let u_v2 = mk_ubuf(p_v2)?;
            let u_comp = mk_ubuf(p_comp)?;

            let mk_bg1 = |pipe: &wgpu::RenderPipeline, u: &wgpu::Buffer, tv: &wgpu::TextureView| {
                device.create_bind_group(&wgpu::BindGroupDescriptor {
                    label: Some("post-bg1"),
                    layout: &pipe.get_bind_group_layout(0),
                    entries: &[
                        wgpu::BindGroupEntry { binding: 0, resource: u.as_entire_binding() },
                        wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(tv) },
                        wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::Sampler(&smp) },
                    ],
                })
            };
            let bg_ext = mk_bg1(&ext_pipe, &u_ext, &hdr_view);
            let bg_h1 = mk_bg1(&blur_pipe, &u_h1, &ba_view);
            let bg_v1 = mk_bg1(&blur_pipe, &u_v1, &bb_view);
            let bg_h2 = mk_bg1(&blur_pipe, &u_h2, &ba_view);
            let bg_v2 = mk_bg1(&blur_pipe, &u_v2, &bb_view);
            let bg_comp = device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("post-bg-comp"),
                layout: &post_pipe.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: u_comp.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&hdr_view) },
                    wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&ba_view) },
                    wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::Sampler(&smp) },
                ],
            });
            Some((ext_pipe, blur_pipe, post_pipe, hdr_view, ba_view, bb_view, bg_ext, bg_h1, bg_v1, bg_h2, bg_v2, bg_comp))
        } else {
            None
        };

        let unpadded_row = width * 4;
        let align = wgpu::COPY_BYTES_PER_ROW_ALIGNMENT;
        let padded_row = unpadded_row.div_ceil(align) * align;
        let readback_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("sw-readback"),
            size: (padded_row * height) as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let t0 = Instant::now();
        let mut enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor { label: Some("sw-frame") });
        // PASS 1: Render 1024x1024 real-time shadow map
        {
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("sw-shadow-pass"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &shadow_view,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Clear(wgpu::Color { r: 1.0, g: 1.0, b: 0.0, a: 1.0 }),
                        store: wgpu::StoreOp::Store,
                    },
                })],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                    view: &shadow_depth_view,
                    depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Store }),
                    stencil_ops: None,
                }),
                ..Default::default()
            });
            pass.set_pipeline(&sh_world_pipe);
            pass.set_bind_group(0, &sh_world_bg, &[]);
            pass.set_vertex_buffer(0, world_vb.slice(..));
            pass.set_index_buffer(world_ib.slice(..), wgpu::IndexFormat::Uint32);
            pass.draw_indexed(0..world_i_count, 0, 0..1);

            pass.set_pipeline(&sh_actor_pipe);
            for (vb, ib, icnt, inst_cnt, sh_bg, _) in &actor_gpu_groups {
                if *inst_cnt > 0 {
                    pass.set_bind_group(0, sh_bg, &[]);
                    pass.set_vertex_buffer(0, vb.slice(..));
                    pass.set_index_buffer(ib.slice(..), wgpu::IndexFormat::Uint32);
                    pass.draw_indexed(0..*icnt, 0, 0..*inst_cnt);
                }
            }
            if let Some((ref sh_hero_pipe, _, ref sh_hero_bg, _, ref h_vb, ref h_ib, h_icnt)) = hero_gpu {
                pass.set_pipeline(sh_hero_pipe);
                pass.set_bind_group(0, sh_hero_bg, &[]);
                pass.set_vertex_buffer(0, h_vb.slice(..));
                pass.set_index_buffer(h_ib.slice(..), wgpu::IndexFormat::Uint32);
                pass.draw_indexed(0..h_icnt, 0, 0..1);
            }
        }
        // PASS 2: Render Sky + Shadowed Static World + Grass + Shadowed Articulated Actors + Hero
        {
            let pass2_view = match post_gpu {
                Some((_, _, _, ref hdr_view, _, _, _, _, _, _, _, _)) => hdr_view,
                None => &color_view,
            };
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("sw-main-pass"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: pass2_view,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Clear(wgpu::Color { r: 0.1, g: 0.35, b: 0.85, a: 0.70 }),
                        store: wgpu::StoreOp::Store,
                    },
                })],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                    view: &main_depth_view,
                    depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Store }),
                    stencil_ops: None,
                }),
                ..Default::default()
            });
            pass.set_pipeline(&sky_pipe);
            pass.set_bind_group(0, &sky_bg, &[]);
            pass.draw(0..3, 0..1);

            pass.set_pipeline(&world_pipe);
            pass.set_bind_group(0, &world_bg, &[]);
            pass.set_vertex_buffer(0, world_vb.slice(..));
            pass.set_index_buffer(world_ib.slice(..), wgpu::IndexFormat::Uint32);
            pass.draw_indexed(0..world_i_count, 0, 0..1);

            if let Some((ref grass_pipe, ref grass_bg, ref g_vb, ref g_ib, g_icnt, g_cnt)) = grass_gpu {
                pass.set_pipeline(grass_pipe);
                pass.set_bind_group(0, grass_bg, &[]);
                pass.set_vertex_buffer(0, g_vb.slice(..));
                pass.set_index_buffer(g_ib.slice(..), wgpu::IndexFormat::Uint32);
                pass.draw_indexed(0..g_icnt, 0, 0..g_cnt);
            }

            pass.set_pipeline(&actor_pipe);
            for (vb, ib, icnt, inst_cnt, _, bg) in &actor_gpu_groups {
                if *inst_cnt > 0 {
                    pass.set_bind_group(0, bg, &[]);
                    pass.set_vertex_buffer(0, vb.slice(..));
                    pass.set_index_buffer(ib.slice(..), wgpu::IndexFormat::Uint32);
                    pass.draw_indexed(0..*icnt, 0, 0..*inst_cnt);
                }
            }
            if let Some((_, ref hero_pipe, _, ref hero_bg, ref h_vb, ref h_ib, h_icnt)) = hero_gpu {
                pass.set_pipeline(hero_pipe);
                pass.set_bind_group(0, hero_bg, &[]);
                pass.set_vertex_buffer(0, h_vb.slice(..));
                pass.set_index_buffer(h_ib.slice(..), wgpu::IndexFormat::Uint32);
                pass.draw_indexed(0..h_icnt, 0, 0..1);
            }
        }
        // PASS 3: Optional Switch Cinema HDR Post-Processing (Bloom Extract -> 4x Gaussian Blur -> Composite)
        if let Some((ref ext_pipe, ref blur_pipe, ref post_pipe, _, ref ba_view, ref bb_view, ref bg_ext, ref bg_h1, ref bg_v1, ref bg_h2, ref bg_v2, ref bg_comp)) = post_gpu {
            let mut run_fs = |view: &wgpu::TextureView, pipe: &wgpu::RenderPipeline, bg: &wgpu::BindGroup| {
                let mut rp = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                    label: Some("sw-post-pass"),
                    color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                        view,
                        resolve_target: None,
                        ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store },
                    })],
                    depth_stencil_attachment: None,
                    ..Default::default()
                });
                rp.set_pipeline(pipe);
                rp.set_bind_group(0, bg, &[]);
                rp.draw(0..3, 0..1);
            };
            run_fs(ba_view, ext_pipe, bg_ext);
            run_fs(bb_view, blur_pipe, bg_h1);
            run_fs(ba_view, blur_pipe, bg_v1);
            run_fs(bb_view, blur_pipe, bg_h2);
            run_fs(ba_view, blur_pipe, bg_v2);
            run_fs(&color_view, post_pipe, bg_comp);
        }
        queue.submit(Some(enc.finish()));
        let _ = device.poll(wgpu::PollType::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        let mut cenc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor { label: Some("sw-copy") });
        cenc.copy_texture_to_buffer(
            wgpu::TexelCopyTextureInfo { texture: &color_tex, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
            wgpu::TexelCopyBufferInfo {
                buffer: &readback_buf,
                layout: wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(padded_row), rows_per_image: Some(height) },
            },
            wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
        );
        queue.submit(Some(cenc.finish()));

        let slice = readback_buf.slice(..);
        let (tx, rx) = std::sync::mpsc::channel();
        slice.map_async(wgpu::MapMode::Read, move |res| { let _ = tx.send(res); });
        let _ = device.poll(wgpu::PollType::Wait);
        rx.recv().map_err(|e| format!("recv failed: {e}"))?.map_err(|e| format!("map failed: {e:?}"))?;
        let mapped = slice.get_mapped_range();
        let mut tight = Vec::with_capacity((unpadded_row * height) as usize);
        for row in 0..height as usize {
            let start = row * padded_row as usize;
            tight.extend_from_slice(&mapped[start..start + unpadded_row as usize]);
        }
        fs::write(rgba_out_path, &tight).map_err(|e| format!("Failed to write {rgba_out_path}: {e}"))?;
        drop(mapped);
        readback_buf.unmap();

        println!(
            "{{\"adapter\":{:?},\"backend\":{:?},\"width\":{},\"height\":{},\"gpuMs\":{:.4}}}",
            adapter_info.name, format!("{:?}", adapter_info.backend), width, height, gpu_ms
        );
        Ok(())
    })
}

fn run_image(
    wgsl_path: &str,
    wg_x: u32,
    wg_y: u32,
    width: u32,
    height: u32,
    params_path: &str,
    rgba_in_path: &str,
    rgba_out_path: &str,
) -> Result<(), String> {
    let source = validate_wgsl(wgsl_path)?;
    let rgba_in = fs::read(rgba_in_path).map_err(|e| format!("Failed to read {rgba_in_path}: {e}"))?;
    if rgba_in.len() != (width * height * 4) as usize {
        return Err(format!("Expected {} bytes in {rgba_in_path}, got {}", width * height * 4, rgba_in.len()));
    }
    let params_bytes = if params_path == "-" {
        None
    } else {
        Some(fs::read(params_path).map_err(|e| format!("Failed to read {params_path}: {e}"))?)
    };

    pollster::block_on(async {
        let instance = wgpu::Instance::default();
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: None,
                force_fallback_adapter: false,
            })
            .await
            .map_err(|e| format!("{}: {e}", "No WebGPU/Metal adapter available"))?;
        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default())
            .await
            .map_err(|e| format!("request_device failed: {e}"))?;

        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some(wgsl_path),
            source: wgpu::ShaderSource::Wgsl(source.into()),
        });
        let pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("purwgsl-image-compute"),
            layout: None,
            module: &shader,
            entry_point: Some("main"),
            compilation_options: Default::default(),
            cache: None,
        });

        let src_tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("tex_0"),
            size: wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
            view_formats: &[],
        });
        queue.write_texture(
            wgpu::TexelCopyTextureInfo { texture: &src_tex, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
            &rgba_in,
            wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(width * 4), rows_per_image: Some(height) },
            wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
        );
        let src_view = src_tex.create_view(&wgpu::TextureViewDescriptor::default());

        let dst_tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("tex_out"),
            size: wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::STORAGE_BINDING | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
        });
        let dst_view = dst_tex.create_view(&wgpu::TextureViewDescriptor::default());

        let pbuf = params_bytes.as_ref().map(|bytes| {
            let b = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("u_params"),
                size: bytes.len() as u64,
                usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&b, 0, bytes);
            b
        });

        let bg = if let Some(ref pb) = pbuf {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("img-bg"),
                layout: &pipeline.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: pb.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&src_view) },
                    wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&dst_view) },
                ],
            })
        } else {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("img-bg"),
                layout: &pipeline.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::TextureView(&src_view) },
                    wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&dst_view) },
                ],
            })
        };

        let unpadded_row = width * 4;
        let align = wgpu::COPY_BYTES_PER_ROW_ALIGNMENT;
        let padded_row = unpadded_row.div_ceil(align) * align;
        let readback = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("img-readback"),
            size: (padded_row * height) as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let t0 = Instant::now();
        let mut enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor { label: Some("img-comp") });
        {
            let mut pass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor::default());
            pass.set_pipeline(&pipeline);
            pass.set_bind_group(0, &bg, &[]);
            pass.dispatch_workgroups(width.div_ceil(wg_x), height.div_ceil(wg_y), 1);
        }
        queue.submit(Some(enc.finish()));
        let _ = device.poll(wgpu::PollType::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        let mut cenc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor { label: Some("img-copy") });
        cenc.copy_texture_to_buffer(
            wgpu::TexelCopyTextureInfo { texture: &dst_tex, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
            wgpu::TexelCopyBufferInfo {
                buffer: &readback,
                layout: wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(padded_row), rows_per_image: Some(height) },
            },
            wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
        );
        queue.submit(Some(cenc.finish()));

        let slice = readback.slice(..);
        let (tx, rx) = std::sync::mpsc::channel();
        slice.map_async(wgpu::MapMode::Read, move |res| { let _ = tx.send(res); });
        let _ = device.poll(wgpu::PollType::Wait);
        rx.recv().map_err(|e| format!("recv failed: {e}"))?.map_err(|e| format!("map failed: {e:?}"))?;
        let mapped = slice.get_mapped_range();
        let mut tight = Vec::with_capacity((unpadded_row * height) as usize);
        for row in 0..height as usize {
            let start = row * padded_row as usize;
            tight.extend_from_slice(&mapped[start..start + unpadded_row as usize]);
        }
        fs::write(rgba_out_path, &tight).map_err(|e| format!("Failed to write {rgba_out_path}: {e}"))?;
        drop(mapped);
        readback.unmap();

        println!(
            "{{\"adapter\":{:?},\"backend\":{:?},\"width\":{},\"height\":{},\"gpuMs\":{:.4}}}",
            adapter_info.name, format!("{:?}", adapter_info.backend), width, height, gpu_ms
        );
        Ok(())
    })
}

fn run_multi(
    wgsl_path: &str,
    workgroups_spec: &str,
    params_path: &str,
    specs: &[String],
) -> Result<(), String> {
    let (actual_wgsl_path, entry_point) = match wgsl_path.split_once('#') {
        Some((p, ep)) if !ep.is_empty() => (p, ep),
        _ => (wgsl_path, "main"),
    };
    let source = validate_wgsl(actual_wgsl_path)?;
    let wg_parts: Vec<u32> = workgroups_spec
        .split(',')
        .map(|s| s.trim().parse::<u32>().unwrap_or(1).max(1))
        .collect();
    let wg_x = *wg_parts.get(0).unwrap_or(&1);
    let wg_y = *wg_parts.get(1).unwrap_or(&1);
    let wg_z = *wg_parts.get(2).unwrap_or(&1);

    let mut const_map: std::collections::HashMap<String, f64> = std::collections::HashMap::new();
    let mut buf_specs: Vec<&String> = Vec::new();
    for spec in specs {
        if let Some(rest) = spec.strip_prefix("const:") {
            let parts: Vec<&str> = rest.splitn(2, '=').collect();
            if parts.len() != 2 {
                return Err(format!("Invalid const spec '{spec}', expected const:NAME=VALUE"));
            }
            let val: f64 = parts[1].parse().map_err(|e| format!("Invalid float in {spec}: {e}"))?;
            const_map.insert(parts[0].to_string(), val);
        } else {
            buf_specs.push(spec);
        }
    }

    pollster::block_on(async {
        let instance = wgpu::Instance::default();
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: None,
                force_fallback_adapter: false,
            })
            .await
            .map_err(|e| format!("{}: {e}", "No WebGPU adapter found"))?;
        let adapter_info = adapter.get_info();
        let mut req_features = wgpu::Features::empty();
        if adapter.features().contains(wgpu::Features::SHADER_F16) {
            req_features |= wgpu::Features::SHADER_F16;
        }
        let (device, queue) = adapter
            .request_device(
                &wgpu::DeviceDescriptor {
                    label: None,
                    required_features: req_features,
                    ..Default::default()
                },
            )
            .await
            .map_err(|e| format!("request_device failed: {e}"))?;

        let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some(actual_wgsl_path),
            source: wgpu::ShaderSource::Wgsl(Cow::Owned(source)),
        });

        let mut bufs: Vec<wgpu::Buffer> = Vec::new();
        let mut rw_outs: Vec<(usize, String, u64)> = Vec::new();
        let mut entries_meta: Vec<(u32, usize, wgpu::BufferBindingType)> = Vec::new();
        let mut next_binding: u32 = 0;

        if params_path != "-" {
            let p_bytes = fs::read(params_path).map_err(|e| format!("Failed to read {params_path}: {e}"))?;
            let p_buf = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
                label: Some("params"),
                contents: &p_bytes,
                usage: wgpu::BufferUsages::UNIFORM,
            });
            let idx = bufs.len();
            bufs.push(p_buf);
            entries_meta.push((next_binding, idx, wgpu::BufferBindingType::Uniform));
            next_binding += 1;
        }

        for spec in buf_specs {
            if let Some(rest) = spec.strip_prefix("u:") {
                let data = fs::read(rest).map_err(|e| format!("Failed to read {rest}: {e}"))?;
                let buf = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
                    label: Some("u-buf"),
                    contents: &data,
                    usage: wgpu::BufferUsages::UNIFORM,
                });
                let idx = bufs.len();
                bufs.push(buf);
                entries_meta.push((next_binding, idx, wgpu::BufferBindingType::Uniform));
                next_binding += 1;
            } else if let Some(rest) = spec.strip_prefix("ro:") {
                let data = fs::read(rest).map_err(|e| format!("Failed to read {rest}: {e}"))?;
                let buf = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
                    label: Some("ro-buf"),
                    contents: &data,
                    usage: wgpu::BufferUsages::STORAGE,
                });
                let idx = bufs.len();
                bufs.push(buf);
                entries_meta.push((next_binding, idx, wgpu::BufferBindingType::Storage { read_only: true }));
                next_binding += 1;
            } else if let Some(rest) = spec.strip_prefix("rw:") {
                let parts: Vec<&str> = rest.splitn(2, ':').collect();
                if parts.len() != 2 {
                    return Err(format!("Invalid rw spec '{spec}', expected rw:<in>:<out>"));
                }
                let data = fs::read(parts[0]).map_err(|e| format!("Failed to read {}: {e}", parts[0]))?;
                let byte_len = data.len() as u64;
                let buf = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
                    label: Some("rw-buf"),
                    contents: &data,
                    usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_SRC,
                });
                let idx = bufs.len();
                bufs.push(buf);
                entries_meta.push((next_binding, idx, wgpu::BufferBindingType::Storage { read_only: false }));
                rw_outs.push((idx, parts[1].to_string(), byte_len));
                next_binding += 1;
            } else {
                return Err(format!("Unknown buffer spec '{spec}', expected u:<in>, ro:<in>, rw:<in>:<out>, or const:K=V"));
            }
        }

        let bgl_entries: Vec<wgpu::BindGroupLayoutEntry> = entries_meta
            .iter()
            .map(|(b, _, ty)| wgpu::BindGroupLayoutEntry {
                binding: *b,
                visibility: wgpu::ShaderStages::COMPUTE,
                ty: wgpu::BindingType::Buffer {
                    ty: *ty,
                    has_dynamic_offset: false,
                    min_binding_size: None,
                },
                count: None,
            })
            .collect();
        let bind_group_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("multi-bgl"),
            entries: &bgl_entries,
        });
        let pipeline_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("multi-pl"),
            bind_group_layouts: &[&bind_group_layout],
            push_constant_ranges: &[],
        });
        let pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("multi-compute"),
            layout: Some(&pipeline_layout),
            module: &module,
            entry_point: Some(entry_point),
            compilation_options: wgpu::PipelineCompilationOptions {
                constants: &const_map.iter().map(|(k, v)| (k.as_str(), *v)).collect::<Vec<(&str, f64)>>(),
                ..Default::default()
            },
            cache: None,
        });

        let bind_entries: Vec<wgpu::BindGroupEntry> = entries_meta
            .iter()
            .map(|(b, idx, _)| wgpu::BindGroupEntry {
                binding: *b,
                resource: bufs[*idx].as_entire_binding(),
            })
            .collect();
        let bind_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("multi-bg"),
            layout: &bind_group_layout,
            entries: &bind_entries,
        });

        let t0 = Instant::now();
        let mut encoder = device.create_command_encoder(&wgpu::CommandEncoderDescriptor { label: Some("multi-enc") });
        {
            let mut cpass = encoder.begin_compute_pass(&wgpu::ComputePassDescriptor::default());
            cpass.set_pipeline(&pipeline);
            cpass.set_bind_group(0, &bind_group, &[]);
            cpass.dispatch_workgroups(wg_x, wg_y, wg_z);
        }
        queue.submit(Some(encoder.finish()));
        let _ = device.poll(wgpu::PollType::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        for (idx, out_path, byte_len) in rw_outs {
            let staging = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("rw-readback"),
                size: byte_len,
                usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            let mut cenc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor { label: Some("rw-copy") });
            cenc.copy_buffer_to_buffer(&bufs[idx], 0, &staging, 0, byte_len);
            queue.submit(Some(cenc.finish()));
            let slice = staging.slice(..);
            let (tx, rx) = std::sync::mpsc::channel();
            slice.map_async(wgpu::MapMode::Read, move |res| { let _ = tx.send(res); });
            let _ = device.poll(wgpu::PollType::Wait);
            rx.recv().map_err(|e| format!("recv failed: {e}"))?.map_err(|e| format!("map failed: {e:?}"))?;
            let mapped = slice.get_mapped_range();
            fs::write(&out_path, &mapped).map_err(|e| format!("Failed to write {out_path}: {e}"))?;
            drop(mapped);
            staging.unmap();
        }

        println!(
            "{{\"adapter\":{:?},\"backend\":{:?},\"workgroups\":[{},{},{}],\"gpuMs\":{:.4}}}",
            adapter_info.name, format!("{:?}", adapter_info.backend), wg_x, wg_y, wg_z, gpu_ms
        );
        Ok(())
    })
}

fn run_render_storage(
    wgsl_path: &str,
    width: u32,
    height: u32,
    params_path: &str,
    rgba_out_path: &str,
    ro_paths: &[String],
) -> Result<(), String> {
    let source = validate_wgsl(wgsl_path)?;
    pollster::block_on(async {
        let instance = wgpu::Instance::default();
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: None,
                force_fallback_adapter: false,
            })
            .await
            .map_err(|e| format!("{}: {e}", "No WebGPU adapter found"))?;
        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default())
            .await
            .map_err(|e| format!("request_device failed: {e}"))?;

        let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some(wgsl_path),
            source: wgpu::ShaderSource::Wgsl(Cow::Owned(source)),
        });
        let format = wgpu::TextureFormat::Rgba8Unorm;
        let pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("render-storage"),
            layout: None,
            vertex: wgpu::VertexState {
                module: &module,
                entry_point: Some("vs_main"),
                buffers: &[],
                compilation_options: wgpu::PipelineCompilationOptions::default(),
            },
            fragment: Some(wgpu::FragmentState {
                module: &module,
                entry_point: Some("fs_main"),
                targets: &[Some(wgpu::ColorTargetState {
                    format,
                    blend: None,
                    write_mask: wgpu::ColorWrites::ALL,
                })],
                compilation_options: wgpu::PipelineCompilationOptions::default(),
            }),
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: None,
            multisample: wgpu::MultisampleState::default(),
            multiview: None,
            cache: None,
        });

        let mut bufs: Vec<wgpu::Buffer> = Vec::new();
        let mut entries_meta: Vec<(u32, usize)> = Vec::new();
        let mut next_binding: u32 = 0;

        if params_path != "-" {
            let p_bytes = fs::read(params_path).map_err(|e| format!("Failed to read {params_path}: {e}"))?;
            let p_buf = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
                label: Some("params"),
                contents: &p_bytes,
                usage: wgpu::BufferUsages::UNIFORM,
            });
            let idx = bufs.len();
            bufs.push(p_buf);
            entries_meta.push((next_binding, idx));
            next_binding += 1;
        }
        for ro in ro_paths {
            let data = fs::read(ro).map_err(|e| format!("Failed to read {ro}: {e}"))?;
            let buf = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
                label: Some("frag-ro"),
                contents: &data,
                usage: wgpu::BufferUsages::STORAGE,
            });
            let idx = bufs.len();
            bufs.push(buf);
            entries_meta.push((next_binding, idx));
            next_binding += 1;
        }

        let bind_entries: Vec<wgpu::BindGroupEntry> = entries_meta
            .iter()
            .map(|(b, idx)| wgpu::BindGroupEntry {
                binding: *b,
                resource: bufs[*idx].as_entire_binding(),
            })
            .collect();
        let bind_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("render-storage-bg"),
            layout: &pipeline.get_bind_group_layout(0),
            entries: &bind_entries,
        });

        let tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("render-storage-tex"),
            size: wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
        });
        let view = tex.create_view(&wgpu::TextureViewDescriptor::default());

        let unpadded_row = width * 4;
        let padded_row = ((unpadded_row + 255) / 256) * 256;
        let readback = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("render-storage-rb"),
            size: (padded_row * height) as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let t0 = Instant::now();
        let mut enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor { label: Some("rs-enc") });
        {
            let mut rpass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("rs-pass"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &view,
                    resolve_target: None,
                    ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store },
                })],
                depth_stencil_attachment: None,
                timestamp_writes: None,
                occlusion_query_set: None,
            });
            rpass.set_pipeline(&pipeline);
            rpass.set_bind_group(0, &bind_group, &[]);
            rpass.draw(0..3, 0..1);
        }
        enc.copy_texture_to_buffer(
            wgpu::TexelCopyTextureInfo { texture: &tex, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
            wgpu::TexelCopyBufferInfo {
                buffer: &readback,
                layout: wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(padded_row), rows_per_image: Some(height) },
            },
            wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
        );
        queue.submit(Some(enc.finish()));
        let _ = device.poll(wgpu::PollType::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        let slice = readback.slice(..);
        let (tx, rx) = std::sync::mpsc::channel();
        slice.map_async(wgpu::MapMode::Read, move |res| { let _ = tx.send(res); });
        let _ = device.poll(wgpu::PollType::Wait);
        rx.recv().map_err(|e| format!("recv failed: {e}"))?.map_err(|e| format!("map failed: {e:?}"))?;
        let mapped = slice.get_mapped_range();
        let mut tight = Vec::with_capacity((unpadded_row * height) as usize);
        for row in 0..height as usize {
            let start = row * padded_row as usize;
            tight.extend_from_slice(&mapped[start..start + unpadded_row as usize]);
        }
        fs::write(rgba_out_path, &tight).map_err(|e| format!("Failed to write {rgba_out_path}: {e}"))?;
        drop(mapped);
        readback.unmap();

        println!(
            "{{\"adapter\":{:?},\"backend\":{:?},\"width\":{},\"height\":{},\"gpuMs\":{:.4}}}",
            adapter_info.name, format!("{:?}", adapter_info.backend), width, height, gpu_ms
        );
        Ok(())
    })
}

// Exercises a single unified mixed-stage WGSL module (`@compute evalTimeline` +
// instanced `@vertex/@fragment` with 3 Texture2D & 2 Samplers + 3-pass Kawase blur + dual-scene transition),
// reading back BOTH the computed `ResolvedLayer` storage buffer (CPU===GPU parity) AND the final RGBA frame!
#[allow(clippy::too_many_arguments)]
fn run_render_motion(
    wgsl_path: &str,
    width: u32,
    height: u32,
    params_path: &str,
    layers_in_path: &str,
    layer_count: u32,
    bg_count: u32,
    resolved_stride: usize,
    msdf_path: &str,
    msdf_w: u32,
    msdf_h: u32,
    media_path: &str,
    media_w: u32,
    media_h: u32,
    blur0_path: &str,
    blur1_path: &str,
    blur2_path: &str,
    trans_path: &str,
    resolved_out_path: &str,
    rgba_out_path: &str,
) -> Result<(), String> {
    let wgsl_src = validate_wgsl(wgsl_path)?;
    let params_bytes = fs::read(params_path).map_err(|e| format!("params: {e}"))?;
    let layers_bytes = fs::read(layers_in_path).map_err(|e| format!("layers: {e}"))?;
    let msdf_bytes = fs::read(msdf_path).map_err(|e| format!("msdf: {e}"))?;
    let media_bytes = fs::read(media_path).map_err(|e| format!("media: {e}"))?;
    let blur0_bytes = fs::read(blur0_path).map_err(|e| format!("blur0: {e}"))?;
    let blur1_bytes = fs::read(blur1_path).map_err(|e| format!("blur1: {e}"))?;
    let blur2_bytes = fs::read(blur2_path).map_err(|e| format!("blur2: {e}"))?;
    let trans_bytes = fs::read(trans_path).map_err(|e| format!("trans: {e}"))?;

    pollster::block_on(async {
        let instance = wgpu::Instance::default();
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: None,
                force_fallback_adapter: false,
            })
            .await
            .map_err(|e| format!("No WebGPU/Metal adapter available: {e}"))?;
        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default())
            .await
            .map_err(|e| format!("request_device failed: {e}"))?;

        let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("motion-studio-mixed"),
            source: wgpu::ShaderSource::Wgsl(wgsl_src.into()),
        });

        let timeline_pipe = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("ms-timeline"),
            layout: None,
            module: &module,
            entry_point: Some("evalTimeline"),
            compilation_options: Default::default(),
            cache: None,
        });
        let quad_attrs = [
            wgpu::VertexAttribute { format: wgpu::VertexFormat::Float32x2, offset: 0, shader_location: 0 },
            wgpu::VertexAttribute { format: wgpu::VertexFormat::Float32x2, offset: 8, shader_location: 1 },
        ];
        let quad_layout = wgpu::VertexBufferLayout {
            array_stride: 16,
            step_mode: wgpu::VertexStepMode::Vertex,
            attributes: &quad_attrs,
        };
        let layer_pipe = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("ms-layer"),
            layout: None,
            vertex: wgpu::VertexState {
                module: &module,
                entry_point: Some("vsLayer_vs"),
                buffers: std::slice::from_ref(&quad_layout),
                compilation_options: Default::default(),
            },
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: None,
            multisample: wgpu::MultisampleState::default(),
            fragment: Some(wgpu::FragmentState {
                module: &module,
                entry_point: Some("fsLayer_fs"),
                targets: &[Some(wgpu::ColorTargetState {
                    format: wgpu::TextureFormat::Rgba8Unorm,
                    blend: Some(wgpu::BlendState::ALPHA_BLENDING),
                    write_mask: wgpu::ColorWrites::ALL,
                })],
                compilation_options: Default::default(),
            }),
            multiview: None,
            cache: None,
        });
        let mk_fs_pipe = |label, ep| device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some(label),
            layout: None,
            vertex: wgpu::VertexState { module: &module, entry_point: Some("vs_fullscreen"), buffers: &[], compilation_options: Default::default() },
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: None,
            multisample: wgpu::MultisampleState::default(),
            fragment: Some(wgpu::FragmentState {
                module: &module,
                entry_point: Some(ep),
                targets: &[Some(wgpu::ColorTargetState {
                    format: wgpu::TextureFormat::Rgba8Unorm,
                    blend: Some(wgpu::BlendState::REPLACE),
                    write_mask: wgpu::ColorWrites::ALL,
                })],
                compilation_options: Default::default(),
            }),
            multiview: None,
            cache: None,
        });
        let blur_pipe = mk_fs_pipe("ms-blur", "fsKawaseBlur_fs");
        let trans_pipe = mk_fs_pipe("ms-trans", "fsTransition_fs");

        let mk_buf = |label, bytes: &[u8], usage| {
            let b = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some(label), size: bytes.len().max(16) as u64, usage, mapped_at_creation: false,
            });
            queue.write_buffer(&b, 0, bytes);
            b
        };
        let p_buf = mk_buf("u_params", &params_bytes, wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST);
        let in_buf = mk_buf("buf_in", &layers_bytes, wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST);
        let out_size = (layer_count as usize * resolved_stride).max(16) as u64;
        let out_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("buf_out"), size: out_size,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_SRC, mapped_at_creation: false,
        });
        let out_read = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("buf_out_read"), size: out_size,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false,
        });
        let b0_buf = mk_buf("blur0", &blur0_bytes, wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST);
        let b1_buf = mk_buf("blur1", &blur1_bytes, wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST);
        let b2_buf = mk_buf("blur2", &blur2_bytes, wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST);
        let t_buf = mk_buf("trans", &trans_bytes, wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST);

        let quad_f32: [f32; 16] = [-0.5, -0.5, 0.0, 1.0,  0.5, -0.5, 1.0, 1.0,  0.5, 0.5, 1.0, 0.0,  -0.5, 0.5, 0.0, 0.0];
        let mut qv_bytes = Vec::with_capacity(64);
        for v in quad_f32 { qv_bytes.extend_from_slice(&v.to_le_bytes()); }
        let quad_vb = mk_buf("quad-vb", &qv_bytes, wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST);
        let qidx: [u16; 6] = [0, 1, 2, 0, 2, 3];
        let mut qi_bytes = Vec::with_capacity(12);
        for v in qidx { qi_bytes.extend_from_slice(&v.to_le_bytes()); }
        let quad_ib = mk_buf("quad-ib", &qi_bytes, wgpu::BufferUsages::INDEX | wgpu::BufferUsages::COPY_DST);

        let upload_tex = |label, bytes: &[u8], tw, th| {
            let tex = device.create_texture(&wgpu::TextureDescriptor {
                label: Some(label),
                size: wgpu::Extent3d { width: tw, height: th, depth_or_array_layers: 1 },
                mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2,
                format: wgpu::TextureFormat::Rgba8Unorm,
                usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
                view_formats: &[],
            });
            queue.write_texture(
                wgpu::TexelCopyTextureInfo { texture: &tex, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
                bytes,
                wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(tw * 4), rows_per_image: Some(th) },
                wgpu::Extent3d { width: tw, height: th, depth_or_array_layers: 1 },
            );
            tex
        };
        let msdf_tex = upload_tex("msdf", &msdf_bytes, msdf_w, msdf_h);
        let media_tex = upload_tex("media", &media_bytes, media_w, media_h);
        let msdf_view = msdf_tex.create_view(&Default::default());
        let media_view = media_tex.create_view(&Default::default());

        let mk_rt = |label, tw, th, extra| device.create_texture(&wgpu::TextureDescriptor {
            label: Some(label),
            size: wgpu::Extent3d { width: tw, height: th, depth_or_array_layers: 1 },
            mip_level_count: 1, sample_count: 1, dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING | extra,
            view_formats: &[],
        });
        let bw = (width / 4).max(1);
        let bh = (height / 4).max(1);
        let slide_tex = mk_rt("slide", width, height, wgpu::TextureUsages::empty());
        let blur_a = mk_rt("blur-a", bw, bh, wgpu::TextureUsages::empty());
        let blur_b = mk_rt("blur-b", bw, bh, wgpu::TextureUsages::empty());
        let out_tex = mk_rt("out", width, height, wgpu::TextureUsages::COPY_SRC);
        let slide_view = slide_tex.create_view(&Default::default());
        let ba_view = blur_a.create_view(&Default::default());
        let bb_view = blur_b.create_view(&Default::default());
        let out_view = out_tex.create_view(&Default::default());

        let clamp_smp = device.create_sampler(&wgpu::SamplerDescriptor {
            label: Some("clamp"), address_mode_u: wgpu::AddressMode::ClampToEdge, address_mode_v: wgpu::AddressMode::ClampToEdge,
            mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear, ..Default::default()
        });
        let repeat_smp = device.create_sampler(&wgpu::SamplerDescriptor {
            label: Some("repeat"), address_mode_u: wgpu::AddressMode::Repeat, address_mode_v: wgpu::AddressMode::Repeat,
            mag_filter: wgpu::FilterMode::Linear, min_filter: wgpu::FilterMode::Linear, ..Default::default()
        });

        let comp_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("comp-bg"),
            layout: &timeline_pipe.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: p_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 1, resource: in_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 2, resource: out_buf.as_entire_binding() },
            ],
        });
        let layer_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("layer-bg"),
            layout: &layer_pipe.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: p_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 3, resource: out_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 4, resource: out_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 5, resource: wgpu::BindingResource::TextureView(&msdf_view) },
                wgpu::BindGroupEntry { binding: 6, resource: wgpu::BindingResource::TextureView(&media_view) },
                wgpu::BindGroupEntry { binding: 7, resource: wgpu::BindingResource::TextureView(&ba_view) },
                wgpu::BindGroupEntry { binding: 8, resource: wgpu::BindingResource::Sampler(&clamp_smp) },
                wgpu::BindGroupEntry { binding: 9, resource: wgpu::BindingResource::Sampler(&repeat_smp) },
            ],
        });
        let mk_blur_bg = |u: &wgpu::Buffer, v: &wgpu::TextureView| device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("blur-bg"),
            layout: &blur_pipe.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry { binding: 10, resource: u.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 5, resource: wgpu::BindingResource::TextureView(v) },
                wgpu::BindGroupEntry { binding: 8, resource: wgpu::BindingResource::Sampler(&clamp_smp) },
            ],
        });
        let bg_b0 = mk_blur_bg(&b0_buf, &slide_view);
        let bg_b1 = mk_blur_bg(&b1_buf, &ba_view);
        let bg_b2 = mk_blur_bg(&b2_buf, &bb_view);
        let trans_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("trans-bg"),
            layout: &trans_pipe.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry { binding: 11, resource: t_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 5, resource: wgpu::BindingResource::TextureView(&slide_view) },
                wgpu::BindGroupEntry { binding: 6, resource: wgpu::BindingResource::TextureView(&media_view) },
                wgpu::BindGroupEntry { binding: 8, resource: wgpu::BindingResource::Sampler(&clamp_smp) },
            ],
        });

        let unpadded_row = width * 4;
        let align = wgpu::COPY_BYTES_PER_ROW_ALIGNMENT;
        let padded_row = unpadded_row.div_ceil(align) * align;
        let img_read = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("ms-img-read"), size: (padded_row * height) as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false,
        });

        let run_fs = |enc: &mut wgpu::CommandEncoder, v: &wgpu::TextureView, pipe: &wgpu::RenderPipeline, bg: &wgpu::BindGroup| {
            let mut rp = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("ms-fs"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: v, resolve_target: None,
                    ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store },
                })],
                ..Default::default()
            });
            rp.set_pipeline(pipe);
            rp.set_bind_group(0, bg, &[]);
            rp.draw(0..3, 0..1);
        };

        let t0 = Instant::now();
        let mut enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor { label: Some("ms-enc") });
        {
            let mut cp = enc.begin_compute_pass(&Default::default());
            cp.set_pipeline(&timeline_pipe);
            cp.set_bind_group(0, &comp_bg, &[]);
            cp.dispatch_workgroups(layer_count.div_ceil(64), 1, 1);
        }
        enc.copy_buffer_to_buffer(&out_buf, 0, &out_read, 0, out_size);
        {
            let mut rp = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("ms-bg"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &slide_view, resolve_target: None,
                    ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store },
                })],
                ..Default::default()
            });
            rp.set_pipeline(&layer_pipe);
            rp.set_bind_group(0, &layer_bg, &[]);
            rp.set_vertex_buffer(0, quad_vb.slice(..));
            rp.set_index_buffer(quad_ib.slice(..), wgpu::IndexFormat::Uint16);
            rp.draw_indexed(0..6, 0, 0..bg_count);
        }
        run_fs(&mut enc, &ba_view, &blur_pipe, &bg_b0);
        run_fs(&mut enc, &bb_view, &blur_pipe, &bg_b1);
        run_fs(&mut enc, &ba_view, &blur_pipe, &bg_b2);
        if layer_count > bg_count {
            let mut rp = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("ms-fg"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &slide_view, resolve_target: None,
                    ops: wgpu::Operations { load: wgpu::LoadOp::Load, store: wgpu::StoreOp::Store },
                })],
                ..Default::default()
            });
            rp.set_pipeline(&layer_pipe);
            rp.set_bind_group(0, &layer_bg, &[]);
            rp.set_vertex_buffer(0, quad_vb.slice(..));
            rp.set_index_buffer(quad_ib.slice(..), wgpu::IndexFormat::Uint16);
            rp.draw_indexed(0..6, 0, bg_count..layer_count);
        }
        run_fs(&mut enc, &out_view, &trans_pipe, &trans_bg);
        enc.copy_texture_to_buffer(
            wgpu::TexelCopyTextureInfo { texture: &out_tex, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
            wgpu::TexelCopyBufferInfo {
                buffer: &img_read,
                layout: wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(padded_row), rows_per_image: Some(height) },
            },
            wgpu::Extent3d { width, height, depth_or_array_layers: 1 },
        );
        queue.submit(Some(enc.finish()));
        let _ = device.poll(wgpu::PollType::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        {
            let slice = out_read.slice(..);
            let (tx, rx) = std::sync::mpsc::channel();
            slice.map_async(wgpu::MapMode::Read, move |res| { let _ = tx.send(res); });
            let _ = device.poll(wgpu::PollType::Wait);
            rx.recv().map_err(|e| format!("recv: {e}"))?.map_err(|e| format!("map: {e:?}"))?;
            let mapped = slice.get_mapped_range();
            fs::write(resolved_out_path, &mapped[..]).map_err(|e| format!("write resolved: {e}"))?;
            drop(mapped);
            out_read.unmap();
        }
        {
            let slice = img_read.slice(..);
            let (tx, rx) = std::sync::mpsc::channel();
            slice.map_async(wgpu::MapMode::Read, move |res| { let _ = tx.send(res); });
            let _ = device.poll(wgpu::PollType::Wait);
            rx.recv().map_err(|e| format!("recv: {e}"))?.map_err(|e| format!("map: {e:?}"))?;
            let mapped = slice.get_mapped_range();
            let mut tight = Vec::with_capacity((unpadded_row * height) as usize);
            for row in 0..height as usize {
                let start = row * padded_row as usize;
                tight.extend_from_slice(&mapped[start..start + unpadded_row as usize]);
            }
            fs::write(rgba_out_path, &tight).map_err(|e| format!("write rgba: {e}"))?;
            drop(mapped);
            img_read.unmap();
        }

        println!(
            "{{\"adapter\":{:?},\"backend\":{:?},\"width\":{},\"height\":{},\"layers\":{},\"gpuMs\":{:.4}}}",
            adapter_info.name, format!("{:?}", adapter_info.backend), width, height, layer_count, gpu_ms
        );
        Ok(())
    })
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() < 3 {
        eprintln!("Usage:\n  wgpu-verify validate <shader.wgsl>\n  wgpu-verify run <shader.wgsl> <workgroup_size> <item_stride> <params.bin|-> <items_in.bin> <items_out.bin> [steps]\n  wgpu-verify render <shader.wgsl> <width> <height> <params.bin|-> <rgba_out.bin>");
        process::exit(2);
    }

    let result = match args[1].as_str() {
        "validate" => validate_wgsl(&args[2]).map(|_| {
            println!("VALID WGSL + MSL: {}", args[2]);
        }),
        "run" => {
            if args.len() < 8 {
                Err("Missing arguments for `run`".to_string())
            } else {
                let wg: u32 = args[3].parse().unwrap_or(64);
                let stride: usize = args[4].parse().unwrap_or(0);
                let steps: u32 = args.get(8).and_then(|s| s.parse().ok()).unwrap_or(1);
                run_compute(&args[2], wg, stride, &args[5], &args[6], &args[7], steps)
            }
        }
        "run-pingpong" => {
            if args.len() < 8 {
                Err("Missing arguments for `run-pingpong`".to_string())
            } else {
                let wg: u32 = args[3].parse().unwrap_or(64);
                let stride: usize = args[4].parse().unwrap_or(0);
                let steps: u32 = args.get(8).and_then(|s| s.parse().ok()).unwrap_or(1);
                run_pingpong(&args[2], wg, stride, &args[5], &args[6], &args[7], steps)
            }
        }
        "run-pingpong-2d" => {
            if args.len() < 11 {
                Err("Missing arguments for `run-pingpong-2d`".to_string())
            } else {
                let wg_x: u32 = args[3].parse().unwrap_or(8);
                let wg_y: u32 = args[4].parse().unwrap_or(8);
                let width: u32 = args[5].parse().unwrap_or(0);
                let height: u32 = args[6].parse().unwrap_or(0);
                let stride: usize = args[7].parse().unwrap_or(0);
                let steps: u32 = args.get(11).and_then(|s| s.parse().ok()).unwrap_or(1);
                run_pingpong_2d(&args[2], wg_x, wg_y, width, height, stride, &args[8], &args[9], &args[10], steps)
            }
        }
        "render" => {
            if args.len() < 7 {
                Err("Missing arguments for `render`".to_string())
            } else {
                let width: u32 = args[3].parse().unwrap_or(0);
                let height: u32 = args[4].parse().unwrap_or(0);
                run_render(&args[2], width, height, &args[5], &args[6])
            }
        }
        "render-mesh" => {
            if args.len() < 11 {
                Err("Missing arguments for `render-mesh`".to_string())
            } else {
                let width: u32 = args[3].parse().unwrap_or(0);
                let height: u32 = args[4].parse().unwrap_or(0);
                let stride: u64 = args[8].parse().unwrap_or(0);
                let sky_path = args.get(11).map(|s| s.as_str());
                run_render_mesh(&args[2], width, height, &args[5], &args[6], &args[7], stride, &args[9], &args[10], sky_path)
            }
        }
        "render-instanced" => {
            if args.len() < 13 {
                Err("Missing arguments for `render-instanced`".to_string())
            } else {
                let width: u32 = args[3].parse().unwrap_or(0);
                let height: u32 = args[4].parse().unwrap_or(0);
                let inst_count: u32 = args[7].parse().unwrap_or(1);
                let stride: u64 = args[10].parse().unwrap_or(0);
                let sky_path = args.get(13).map(|s| s.as_str());
                let track_spec = if args.len() >= 19 {
                    let ts: u64 = args[17].parse().unwrap_or(0);
                    Some((args[14].as_str(), args[15].as_str(), args[16].as_str(), ts, args[18].as_str()))
                } else {
                    None
                };
                let atlas_spec = if args.len() >= 22 {
                    let aw: u32 = args[20].parse().unwrap_or(0);
                    let ah: u32 = args[21].parse().unwrap_or(0);
                    Some((args[19].as_str(), aw, ah))
                } else {
                    None
                };
                let scenery_spec = if args.len() >= 26 {
                    let ss: u64 = args[23].parse().unwrap_or(0);
                    Some((args[22].as_str(), ss, args[24].as_str(), args[25].as_str()))
                } else {
                    None
                };
                run_render_instanced(
                    &args[2], width, height, &args[5], &args[6], inst_count,
                    &args[8], &args[9], stride, &args[11], &args[12], sky_path, track_spec,
                    atlas_spec, scenery_spec,
                )
            }
        }
        "gen-3d" => {
            if args.len() < 12 {
                Err("Missing arguments for `gen-3d`".to_string())
            } else {
                let wg_x: u32 = args[3].parse().unwrap_or(4);
                let wg_y: u32 = args[4].parse().unwrap_or(4);
                let wg_z: u32 = args[5].parse().unwrap_or(4);
                let w: u32 = args[6].parse().unwrap_or(0);
                let h: u32 = args[7].parse().unwrap_or(0);
                let d: u32 = args[8].parse().unwrap_or(0);
                let stride: usize = args[9].parse().unwrap_or(4);
                run_gen_3d(&args[2], wg_x, wg_y, wg_z, w, h, d, stride, &args[10], &args[11])
            }
        }
        "render-volumetric" => {
            if args.len() < 11 {
                Err("Missing arguments for `render-volumetric`".to_string())
            } else {
                let w: u32 = args[3].parse().unwrap_or(0);
                let h: u32 = args[4].parse().unwrap_or(0);
                let vw: u32 = args[5].parse().unwrap_or(0);
                let vh: u32 = args[6].parse().unwrap_or(0);
                let vd: u32 = args[7].parse().unwrap_or(0);
                let jet_spec = if args.len() >= 20 {
                    let j_cnt: u32 = args[14].parse().unwrap_or(1);
                    let j_stride: u64 = args[17].parse().unwrap_or(0);
                    Some((
                        args[11].as_str(), args[12].as_str(), args[13].as_str(), j_cnt,
                        args[15].as_str(), args[16].as_str(), j_stride, args[18].as_str(), args[19].as_str(),
                    ))
                } else {
                    None
                };
                let base_spec = if args.len() >= 26 {
                    let b_stride: u64 = args[24].parse().unwrap_or(0);
                    let b_tex = if args.len() >= 29 {
                        let tw: u32 = args[27].parse().unwrap_or(0);
                        let th: u32 = args[28].parse().unwrap_or(0);
                        Some((args[26].as_str(), tw, th))
                    } else {
                        None
                    };
                    Some((args[20].as_str(), args[21].as_str(), args[22].as_str(), args[23].as_str(), b_stride, args[25].as_str(), b_tex))
                } else {
                    None
                };
                run_render_volumetric(&args[2], w, h, vw, vh, vd, &args[8], &args[9], &args[10], jet_spec, base_spec)
            }
        }
        "render-shadowed" => {
            if args.len() < 18 {
                Err("Missing arguments for `render-shadowed`".to_string())
            } else {
                let w: u32 = args[2].parse().unwrap_or(0);
                let h: u32 = args[3].parse().unwrap_or(0);
                let aw: u32 = args[11].parse().unwrap_or(0);
                let ah: u32 = args[12].parse().unwrap_or(0);
                let stride: u64 = args[15].parse().unwrap_or(0);
                let mut groups: Vec<(&str, &str, &str, u32)> = Vec::new();
                let mut hero_opt = None;
                let mut grass_opt = None;
                let mut post_opt = None;
                let mut i = 18;
                while i < args.len() {
                    if args[i] == "--hero" && i + 10 < args.len() {
                        let hw: u32 = args[i + 4].parse().unwrap_or(0);
                        let hh: u32 = args[i + 5].parse().unwrap_or(0);
                        let hstride: u64 = args[i + 8].parse().unwrap_or(0);
                        hero_opt = Some((
                            args[i + 1].as_str(), args[i + 2].as_str(), args[i + 3].as_str(),
                            hw, hh, args[i + 6].as_str(), args[i + 7].as_str(), hstride,
                            args[i + 9].as_str(), args[i + 10].as_str(),
                        ));
                        i += 11;
                    } else if args[i] == "--grass" && i + 7 < args.len() {
                        let gstride: u64 = args[i + 4].parse().unwrap_or(0);
                        let gcnt: u32 = args[i + 7].parse().unwrap_or(0);
                        grass_opt = Some((
                            args[i + 1].as_str(), args[i + 2].as_str(), args[i + 3].as_str(),
                            gstride, args[i + 5].as_str(), args[i + 6].as_str(), gcnt,
                        ));
                        i += 8;
                    } else if args[i] == "--post" && i + 9 < args.len() {
                        post_opt = Some((
                            args[i + 1].as_str(), args[i + 2].as_str(), args[i + 3].as_str(),
                            args[i + 4].as_str(), args[i + 5].as_str(), args[i + 6].as_str(),
                            args[i + 7].as_str(), args[i + 8].as_str(), args[i + 9].as_str(),
                        ));
                        i += 10;
                    } else if i + 3 < args.len() {
                        let cnt: u32 = args[i + 3].parse().unwrap_or(0);
                        groups.push((args[i].as_str(), args[i + 1].as_str(), args[i + 2].as_str(), cnt));
                        i += 4;
                    } else {
                        break;
                    }
                }
                run_render_shadowed(
                    w, h, &args[4], &args[5], &args[6], &args[7], &args[8], &args[9],
                    &args[10], aw, ah, &args[13], &args[14], stride, &args[16], &args[17],
                    &groups, hero_opt, grass_opt, post_opt,
                )
            }
        }
        "run-image" => {
            if args.len() < 10 {
                Err("Missing arguments for `run-image`".to_string())
            } else {
                let wg_x: u32 = args[3].parse().unwrap_or(8);
                let wg_y: u32 = args[4].parse().unwrap_or(8);
                let w: u32 = args[5].parse().unwrap_or(0);
                let h: u32 = args[6].parse().unwrap_or(0);
                run_image(&args[2], wg_x, wg_y, w, h, &args[7], &args[8], &args[9])
            }
        }
        "validate-f64" => {
            if args.len() < 3 {
                Err("Missing path for `validate-f64`".to_string())
            } else {
                validate_wgsl_f64_spv(&args[2]).map(|msg| println!("{msg}"))
            }
        }
        "run-multi" => {
            if args.len() < 6 {
                Err("Missing arguments for `run-multi`".to_string())
            } else {
                run_multi(&args[2], &args[3], &args[4], &args[5..])
            }
        }
        "render-storage" => {
            if args.len() < 8 {
                Err("Missing arguments for `render-storage`".to_string())
            } else {
                let w: u32 = args[3].parse().unwrap_or(0);
                let h: u32 = args[4].parse().unwrap_or(0);
                run_render_storage(&args[2], w, h, &args[5], &args[6], &args[7..])
            }
        }
        "render-motion" => {
            if args.len() < 22 {
                Err("Missing arguments for `render-motion`".to_string())
            } else {
                run_render_motion(
                    &args[2],
                    args[3].parse().unwrap_or(0),
                    args[4].parse().unwrap_or(0),
                    &args[5],
                    &args[6],
                    args[7].parse().unwrap_or(0),
                    args[8].parse().unwrap_or(0),
                    args[9].parse().unwrap_or(0),
                    &args[10],
                    args[11].parse().unwrap_or(0),
                    args[12].parse().unwrap_or(0),
                    &args[13],
                    args[14].parse().unwrap_or(0),
                    args[15].parse().unwrap_or(0),
                    &args[16],
                    &args[17],
                    &args[18],
                    &args[19],
                    &args[20],
                    &args[21],
                )
            }
        }
        other => Err(format!("Unknown subcommand: {other}")),
    };

    if let Err(err) = result {
        eprintln!("{err}");
        process::exit(1);
    }
}
