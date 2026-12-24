import { describe, expect, it, vi } from "vitest";
import {
  defineChannel,
  portTransport,
  type Event,
  type Request,
} from "../src/protocol";
import { WorkerClient } from "../src/client";

// Toy channel: a test pretend-worker that adds a number.
type TestReq =
  | Request<"add", { x: number; y: number }>
  | Request<"ping", undefined>
  | Request<"stream", undefined>;

type TestEvt =
  | Event<"sum", { value: number }>
  | Event<"pong", undefined>
  | Event<"tick", { n: number }>
  | Event<"error", { message: string }>;

const TEST_CHANNEL = defineChannel<TestReq, TestEvt>("test");

/** Spin up a MessageChannel + wire a dumb worker-side handler. The
 *  worker side echoes requests as the matching event kind with the
 *  correlation id set. */
function withLoopback(workerHandler: (data: unknown) => void) {
  const chan = new MessageChannel();
  const clientTransport = portTransport(chan.port1);

  // Worker-side listens on port2.
  chan.port2.addEventListener("message", (ev) => workerHandler(ev.data));
  chan.port2.start();

  return {
    clientTransport,
    workerPost: (data: unknown) => chan.port2.postMessage(data),
    close: () => {
      chan.port1.close();
      chan.port2.close();
    },
  };
}

describe("WorkerClient", () => {
  it("round-trips a request via correlation id", async () => {
    const { clientTransport, workerPost, close } = withLoopback((data) => {
      const env = data as {
        kind: "req";
        channel: string;
        req: { id: string; type: string; payload: { x: number; y: number } };
      };
      if (env.req.type !== "add") return;
      const { x, y } = env.req.payload;
      workerPost({
        kind: "evt",
        channel: env.channel,
        evt: {
          correlationId: env.req.id,
          type: "sum",
          payload: { value: x + y },
        },
      });
    });
    const client = new WorkerClient(clientTransport, TEST_CHANNEL);

    const result = await client.request("add", { x: 2, y: 3 }, "sum");
    expect(result.value).toBe(3 + 2);

    client.dispose();
    close();
  });

  it("delivers streaming events via .on()", async () => {
    const { clientTransport, workerPost, close } = withLoopback((data) => {
      const env = data as {
        kind: "req";
        channel: string;
        req: { type: string };
      };
      if (env.req.type !== "stream") return;
      for (let n = 1; n <= 3; n++) {
        workerPost({
          kind: "evt",
          channel: env.channel,
          evt: { type: "tick", payload: { n } },
        });
      }
    });
    const client = new WorkerClient(clientTransport, TEST_CHANNEL);
    const ticks: number[] = [];
    client.on("tick", (p) => ticks.push(p.n));
    client.send("stream", undefined);

    // Drain microtasks until we get three.
    await new Promise<void>((resolve) => {
      const check = () =>
        ticks.length === 3 ? resolve() : setTimeout(check, 1);
      check();
    });
    expect(ticks).toEqual([1, 2, 3]);

    client.dispose();
    close();
  });

  it("routes error events on a correlated request as a rejection", async () => {
    const { clientTransport, workerPost, close } = withLoopback((data) => {
      const env = data as {
        kind: "req";
        channel: string;
        req: { id: string; type: string };
      };
      workerPost({
        kind: "evt",
        channel: env.channel,
        evt: {
          correlationId: env.req.id,
          type: "error",
          payload: { message: "boom" },
        },
      });
    });
    const client = new WorkerClient(clientTransport, TEST_CHANNEL);
    await expect(client.request("add", { x: 1, y: 1 }, "sum")).rejects.toThrow(
      /boom/,
    );
    client.dispose();
    close();
  });

  it("ignores envelopes for other channels", async () => {
    const { clientTransport, workerPost, close } = withLoopback(() => {
      // Worker will emit a tick on a DIFFERENT channel - must be ignored.
    });
    const client = new WorkerClient(clientTransport, TEST_CHANNEL);
    const handler = vi.fn();
    client.on("tick", handler);

    workerPost({
      kind: "evt",
      channel: "other",
      evt: { type: "tick", payload: { n: 99 } },
    });
    // Also send a correctly-channeled one so we know dispatch is working.
    workerPost({
      kind: "evt",
      channel: "test",
      evt: { type: "tick", payload: { n: 1 } },
    });
    await new Promise((r) => setTimeout(r, 10));

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ n: 1 });

    client.dispose();
    close();
  });

  it("rejects pending requests on dispose", async () => {
    const { clientTransport, close } = withLoopback(() => {
      // Never reply.
    });
    const client = new WorkerClient(clientTransport, TEST_CHANNEL);
    const pending = client.request("add", { x: 1, y: 1 }, "sum");
    client.dispose();
    await expect(pending).rejects.toThrow(/disposed/);
    close();
  });

  it("rejects with protocol-mismatch when reply type isn't the expected kind", async () => {
    const { clientTransport, workerPost, close } = withLoopback((data) => {
      const env = data as {
        kind: "req";
        channel: string;
        req: { id: string; type: string };
      };
      // Reply with `pong` to an `add` request - mismatched kind.
      workerPost({
        kind: "evt",
        channel: env.channel,
        evt: {
          correlationId: env.req.id,
          type: "pong",
          payload: undefined,
        },
      });
    });
    const client = new WorkerClient(clientTransport, TEST_CHANNEL);
    await expect(client.request("add", { x: 1, y: 1 }, "sum")).rejects.toThrow(
      /expected "sum" reply/,
    );
    client.dispose();
    close();
  });
});
