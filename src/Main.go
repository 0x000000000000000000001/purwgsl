package Main

import (
	"os"
	"path/filepath"
)

func MkdirRecursive(dir string) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		panic(err)
	}
}

func DirnamePath(p string) string {
	return filepath.Dir(p)
}

func CliArgs() []string {
	if len(os.Args) <= 1 {
		return []string{}
	}
	out := make([]string, len(os.Args)-1)
	copy(out, os.Args[1:])
	return out
}

func ExitFailure() {
	os.Exit(1)
}
