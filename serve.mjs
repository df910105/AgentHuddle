// Shows the page at http://localhost:4500 while developing. This computer only.
import fs from "node:fs";
import http from "node:http";

http
  .createServer((request, response) => {
    if (request.url.split("?")[0] !== "/") return response.writeHead(404).end();
    response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    response.end(fs.readFileSync(new URL("public/index.html", import.meta.url)));
  })
  .listen(4500, "127.0.0.1", () => console.log("http://localhost:4500"));
