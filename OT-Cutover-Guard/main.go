package main

import (
	"embed"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os/exec"
	"runtime"
	"strconv"
	"time"
)

//go:embed web/*
var assets embed.FS

const version = "0.1.0"

func appHandler() http.Handler {
	content, err := fs.Sub(assets, "web")
	if err != nil {
		panic(err)
	}
	files := http.FileServer(http.FS(content))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Frame-Options", "DENY")
		switch r.Method {
		case http.MethodGet, http.MethodHead:
		default:
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		// Only allow local host names (also makes DNS rebinding ineffective).
		host, _, err := net.SplitHostPort(r.Host)
		if err != nil {
			host = r.Host
		}
		if host != "127.0.0.1" && host != "localhost" {
			http.Error(w, "Local requests only", http.StatusForbidden)
			return
		}
		switch r.URL.Path {
		case "/", "/index.html", "/style.css", "/engine.js", "/app.js", "/demo.js":
			files.ServeHTTP(w, r)
		default:
			http.NotFound(w, r)
		}
	})
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	if err := cmd.Start(); err != nil {
		log.Printf("Open %s manually (%v)", url, err)
	} else {
		go func() {
			_ = cmd.Wait()
		}()
	}
}

func main() {
	port := flag.Int("port", 8769, "local HTTP port")
	noBrowser := flag.Bool("no-browser", false, "do not launch a browser")
	printVersion := flag.Bool("version", false, "print version")
	flag.Parse()
	if *printVersion {
		fmt.Println("OT Cutover Guard", version)
		return
	}
	if *port < 1024 || *port > 65535 {
		log.Fatal("Choose a port between 1024 and 65535")
	}
	addr := "127.0.0.1:" + strconv.Itoa(*port)
	listener, err := net.Listen("tcp4", addr)
	if err != nil {
		log.Fatalf("Cannot listen on %s: %v; try -port 8770", addr, err)
	}
	url := "http://" + addr
	fmt.Printf("OT Cutover Guard %s\n%s\nPress Ctrl+C to stop.\n", version, url)
	if !*noBrowser {
		openBrowser(url)
	}
	server := &http.Server{
		Handler: appHandler(), ReadHeaderTimeout: 5*time.Second,
		ReadTimeout: 10*time.Second, WriteTimeout: 15*time.Second,
		IdleTimeout: 45*time.Second, MaxHeaderBytes: 8192,
	}
	log.Fatal(server.Serve(listener))
}
