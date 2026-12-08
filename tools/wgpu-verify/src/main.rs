use std::env;
use std::fs;
use std::process;
use std::time::Instant;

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

    // Also verify Metal Shading Language lowering (Apple Silicon Metal 2.1+)
    let mut msl_options = naga::back::msl::Options::default();
    msl_options.lang_version = (2, 1);
    let msl_pipeline = naga::back::msl::PipelineOptions::default();
    let _ = naga::back::msl::write_string(&module, &info, &msl_options, &msl_pipeline)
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
            .ok_or_else(|| "No WebGPU/Metal adapter available".to_string())?;

        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default(), None)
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
        device.poll(wgpu::Maintain::Wait);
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
        device.poll(wgpu::Maintain::Wait);
        let gpu_ms = t0.elapsed().as_secs_f64() * 1000.0;

        let mut copy_enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor::default());
        copy_enc.copy_buffer_to_buffer(&items_buf, 0, &readback_buf, 0, items_in.len() as u64);
        queue.submit(Some(copy_enc.finish()));

        let slice = readback_buf.slice(..);
        let (tx, rx) = std::sync::mpsc::channel();
        slice.map_async(wgpu::MapMode::Read, move |res| {
            let _ = tx.send(res);
        });
        device.poll(wgpu::Maintain::Wait);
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
            .ok_or_else(|| "No WebGPU/Metal adapter available".to_string())?;

        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default(), None)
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

        device.poll(wgpu::Maintain::Wait);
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
        device.poll(wgpu::Maintain::Wait);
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
        device.poll(wgpu::Maintain::Wait);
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
            .ok_or_else(|| "No WebGPU/Metal adapter available".to_string())?;

        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default(), None)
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

        device.poll(wgpu::Maintain::Wait);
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
        device.poll(wgpu::Maintain::Wait);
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
        device.poll(wgpu::Maintain::Wait);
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
            .ok_or_else(|| "No WebGPU/Metal adapter available".to_string())?;

        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default(), None)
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

        device.poll(wgpu::Maintain::Wait);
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
        device.poll(wgpu::Maintain::Wait);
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
        device.poll(wgpu::Maintain::Wait);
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
            .ok_or_else(|| "No WebGPU/Metal adapter available".to_string())?;

        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default(), None)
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

        device.poll(wgpu::Maintain::Wait);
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
        device.poll(wgpu::Maintain::Wait);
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
        device.poll(wgpu::Maintain::Wait);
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
            .ok_or_else(|| "No WebGPU/Metal adapter available".to_string())?;
        let adapter_info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor::default(), None)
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
        let track_bg = track_gpu.as_ref().zip(pbuf.as_ref()).map(|((tp, _, _, _), pb)| {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bg-track"),
                layout: &tp.get_bind_group_layout(0),
                entries: &[wgpu::BindGroupEntry { binding: 0, resource: pb.as_entire_binding() }],
            })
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

        device.poll(wgpu::Maintain::Wait);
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
            pass.set_pipeline(&pipeline);
            if let Some(ref bg) = main_bg {
                pass.set_bind_group(0, bg, &[]);
            }
            pass.set_vertex_buffer(0, vbuf.slice(..));
            pass.set_index_buffer(ibuf.slice(..), wgpu::IndexFormat::Uint32);
            pass.draw_indexed(0..index_count, 0, 0..instance_count);
        }
        queue.submit(Some(encoder.finish()));
        device.poll(wgpu::Maintain::Wait);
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
        device.poll(wgpu::Maintain::Wait);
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
                run_render_instanced(
                    &args[2], width, height, &args[5], &args[6], inst_count,
                    &args[8], &args[9], stride, &args[11], &args[12], sky_path, track_spec,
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
