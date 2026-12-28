import type { Answer, Task } from "./runtime.ts";

type ID = string | number;
type Artifact = { kind: string; url?: string; file_id?: ID };
type Message = {
  id: ID;
  role: string;
  content: string;
  status: string;
  artifacts?: Artifact[];
  updated_at?: string;
};
type Sent = { chat_id: ID; assistant_message_id: ID; cloud?: boolean };
export type StudioBindings = {
  // Bind the existing authorised client, upload helper and task runner from /reliseii/app.
  // Never take an API key, role, tariff or model name from an end user.
  account: () => ID | null;
  authorize: (request: Task) => Promise<boolean>;
  upload: (file: File, chatId: ID | null, signal: AbortSignal) => Promise<{ file_id: ID }>;
  call: <T>(
    action: "r_send" | "r_poll" | "r_cancel",
    args: { body?: Record<string, unknown>; query?: Record<string, unknown>; signal?: AbortSignal },
  ) => Promise<T>;
  start: (id: ID, cloud?: boolean) => void;
  image: (artifact: Artifact, signal: AbortSignal) => Promise<Blob>;
};

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      reject(new Error("cancelled"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    if (signal.aborted) cancel();
    else signal.addEventListener("abort", cancel, { once: true });
  });
}

// One weakly held server chat per workspace. Clearing the conversation or changing
// account cannot reattach a new message to the previous user's server chat.
export function studioWork(client: StudioBindings) {
  const chats = new WeakMap<object, { account: ID; chat: ID }>();
  return async function run(task: Task): Promise<Answer> {
    const { signal, photos, messages, session } = task;
    const account = client.account();
    if (account === null) throw new Error("login");
    const check = () => {
      signal.throwIfAborted();
      if (client.account() !== account) throw new Error("account-changed");
    };
    check();
    if (!(await client.authorize(task))) throw new Error("declined");
    check();
    const previous = chats.get(session);
    const chat_id = previous?.account === account ? previous.chat : null;
    const file_ids: ID[] = [];
    for (const file of photos) {
      const result = await client.upload(file, chat_id, signal);
      check();
      if (!result.file_id) throw new Error("upload");
      file_ids.push(result.file_id);
    }
    const text = messages[messages.length - 1]?.text.trim();
    if (!text) throw new Error("prompt");
    const sent = await client.call<Sent>("r_send", {
      body: {
        request_id: crypto.randomUUID(),
        chat_id,
        text,
        file_ids,
        mode: "auto",
        kind: "chat",
      },
      signal,
    });
    if (!sent?.assistant_message_id || !sent.chat_id) throw new Error("send");
    const id = sent.assistant_message_id;
    const cancel = () => {
      if (client.account() === account)
        void client.call("r_cancel", { body: { message_id: id } }).catch(() => {});
    };
    if (signal.aborted) {
      cancel();
      signal.throwIfAborted();
    }
    check();
    chats.set(session, { account, chat: sent.chat_id });
    signal.addEventListener("abort", cancel, { once: true });
    try {
      client.start(id, sent.cloud);
      let rendered = "",
        after = "";
      const deadline = Date.now() + 180000;
      while (Date.now() < deadline) {
        check();
        const poll = await client.call<{ messages: Message[] }>("r_poll", {
          query: { id: sent.chat_id, after },
          signal,
        });
        check();
        const answer = poll.messages?.find((m) => m.role === "assistant" && m.id === id);
        if (answer?.status === "error" || answer?.status === "cancelled" || answer?.status === "canceled")
          throw new Error("failed");
        if (answer?.content && answer.content.startsWith(rendered)) {
          task.delta(answer.content.slice(rendered.length));
          rendered = answer.content;
        }
        if (answer?.updated_at) after = answer.updated_at;
        if (answer?.status === "done") {
          const file = answer.artifacts?.find((a) => a.kind === "image" && a.url);
          const image = file ? await client.image(file, signal) : undefined;
          check();
          return { text: answer.content, image };
        }
        await pause(answer?.status === "streaming" ? 550 : 1100, signal);
      }
      cancel();
      throw new Error("timeout");
    } finally {
      signal.removeEventListener("abort", cancel);
    }
  };
}
