"use client";

import { useParams } from "next/navigation";
import { PromptEditor } from "@/components/admin/prompts/PromptEditor";
import "../../editor.css";

export default function EditPromptPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params?.id);

  if (!Number.isInteger(id) || id <= 0) {
    return (
      <article className="pe-card">
        <p className="pe-error" role="alert">
          Invalid prompt ID.
        </p>
      </article>
    );
  }

  return <PromptEditor promptId={id} />;
}
