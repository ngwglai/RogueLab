// Portable offline Windows launcher. Fixed loopback origin keeps IndexedDB stable.
package main

import (
	"embed"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os/exec"
	"time"
)

//go:embed all:dist
var assets embed.FS

func main() {
	const address = "127.0.0.1:47816"
	listener, err := net.Listen("tcp", address)
	if err != nil {
		log.Fatal(err)
	}
	files, err := fs.Sub(assets, "dist")
	if err != nil {
		log.Fatal(err)
	}
	static := http.FileServer(http.FS(files))
	server := http.Server{ReadHeaderTimeout: 5 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != address {
			http.Error(w, "Invalid host", 403)
			return
		}
		w.Header().Set("Cache-Control", "no-cache")
		static.ServeHTTP(w, r)
	})}
	log.Println("RogueLab http://" + address + "/ (Ctrl+C to stop)")
	if err := exec.Command("rundll32", "url.dll,FileProtocolHandler", "http://"+address+"/").Start(); err != nil {
		log.Print(err)
	}
	log.Fatal(server.Serve(listener))
}
