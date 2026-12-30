package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestLocalApp(t *testing.T) {
	for _, tc := range []struct {
		method, host, path string
		status int
	}{
		{"GET", "127.0.0.1:8769", "/", 200},
		{"GET", "localhost:8769", "/engine.js", 200},
		{"HEAD", "localhost", "/style.css", 200},
		{"GET", "example.com", "/", 403},
		{"POST", "localhost", "/", 405},
		{"GET", "localhost", "/private", 404},
	} {
		r := httptest.NewRequest(tc.method, "http://"+tc.host+tc.path, nil)
		w := httptest.NewRecorder()
		appHandler().ServeHTTP(w, r)
		if w.Code != tc.status {
			t.Errorf("%s %s %s: got %d want %d", tc.method, tc.host, tc.path, w.Code, tc.status)
		}
		if !strings.Contains(w.Header().Get("Content-Security-Policy"), "connect-src 'none'") {
			t.Error("missing network isolation policy")
		}
	}
}
