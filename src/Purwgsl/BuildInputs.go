package Purwgsl_BuildInputs

import (
	"errors"
	"os"
	"strings"
	"syscall"
)

func IsMissingFile(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, os.ErrNotExist) || errors.Is(err, syscall.ENOENT) || errors.Is(err, syscall.ENOTDIR) {
		return true
	}
	msg := err.Error()
	return strings.Contains(msg, "no such file or directory") || strings.Contains(msg, "not a directory")
}
