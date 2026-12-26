"use client";
import { useState } from "react";
import { DEFAULT_PROMPTS, PROMPT_KINDS, PROMPT_LABELS, promptMax, type PromptKind, type Prompts } from "@/lib/studio/types";
import { ErrorBox, Section } from "../ui";
import { api, errorText } from "./api";

const HINTS: Prompts = {
  title: "ამ წესებით Claude ყოველი ვიდეოსთვის 3 სათაურს წერს.",
  thumbnail: "ამ წესებით საიტი თითო სათაურს თავის თამბნეილს უხატავს. {title} და {script} ჩანაცვლდება ვიდეოს სათაურითა და აღწერით. სტრიქონი, რომელიც [არხის სახელით] იწყება, მხოლოდ იმ არხის ვიდეოებზე მოქმედებს.",
  description: "ამ წესებით Claude SEO აღწერასა და keyword-ებს წერს.",
};

function Editor({ kind, saved, onSaved }: { kind: PromptKind; saved: string; onSaved: (p: Prompts) => void }) {
  const [text, setText] = useState(saved);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const save = async (value: string) => {
    setState("saving"); setError(null);
    try {
      const { prompts } = await api<{ prompts: Prompts }>("PUT", "/prompts", { kind, text: value });
      onSaved(prompts); setText(prompts[kind]); setState("saved");
    } catch (e) { setError(errorText(e)); setState("idle"); }
  };
  return (
    <Section title={PROMPT_LABELS[kind]}>
      <label className="grid gap-2">
        <span className="text-muted">{HINTS[kind]}</span>
        <textarea className="input min-h-[260px] leading-relaxed" maxLength={promptMax(kind)} value={text} onChange={(e) => { setText(e.target.value); setState("idle"); }} />
      </label>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" disabled={state === "saving" || text.trim() === saved} onClick={() => save(text)}>{state === "saving" ? "ინახება…" : "შენახვა"}</button>
        {saved !== DEFAULT_PROMPTS[kind] && <button type="button" className="chip hover:border-brand" onClick={() => setText(DEFAULT_PROMPTS[kind])}>საწყისი ტექსტის ჩასმა</button>}
        <span role="status" className="text-sm text-good">{state === "saved" && "შენახულია"}</span>
      </div>
      {error && <ErrorBox message={error} />}
    </Section>
  );
}

export default function PromptLibrary({ prompts, onChange }: { prompts: Prompts; onChange: (p: Prompts) => void }) {
  return <div className="grid gap-6">{PROMPT_KINDS.map((k) => <Editor key={k} kind={k} saved={prompts[k]} onSaved={onChange} />)}</div>;
}
