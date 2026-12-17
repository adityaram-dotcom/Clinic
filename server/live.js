export function liveUpdates() {
  const streams = new Set();
  return {
    notify(scope) {
      return Promise.all(
        [...streams]
          .filter((stream) => stream.scope === scope)
          .map((stream) => stream.send("change")),
      );
    },
    connect(authenticate) {
      return async (req, res) => {
        res.set({
          "Content-Type": "text/event-stream",
          "X-Accel-Buffering": "no",
        });
        res.flushHeaders();
        let closed = false;
        const stream = {
          scope: req.user.workspace_id,
          async send(event) {
            try {
              const user = await authenticate(req.session);
              if (closed) return;
              if (!user) {
                res.end("event: revoked\ndata: {}\n\n");
              } else if (!res.write(`event: ${event}\ndata: {}\n\n`)) {
                res.end();
              }
            } catch (error) {
              console.error(
                "Live session check failed:",
                error.code ?? error.name,
              );
              if (!closed) res.end();
            }
          },
        };
        streams.add(stream);
        const timer = setInterval(() => stream.send("heartbeat"), 20_000);
        res.on("close", () => {
          closed = true;
          clearInterval(timer);
          streams.delete(stream);
        });
        await stream.send("ready");
      };
    },
  };
}
