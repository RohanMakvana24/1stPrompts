"use client";

import { useState } from "react";
import {
  CUSTOMIZATION_TYPES,
  type CustomizationField,
  type CustomizationType,
  type PromptFormState,
} from "@/lib/admin-prompts";

const typeLabels = {
  text: "Text",
  image: "Image",
  color: "Color",
  date: "Date",
  dropdown: "Dropdown",
};

function replaceVariables(template: string, values: Record<string, string>) {
  return template.replace(/\{\{([^{}]*)\}\}/g, (placeholder: string, variable: string) => {
    const key = variable.trim();
    return Object.hasOwn(values, key) ? values[key] : placeholder;
  });
}

function CustomizationPreview({ form }: { form: PromptFormState }) {
  const fields = form.customization_fields;
  const [draftValues, setDraftValues] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const values = fields.map((field, index) => draftValues[index] ?? field.default ?? "");
  const missingRequired = fields.some((field, index) => field.required && !values[index].trim());
  const replacements = Object.fromEntries(fields.map((field, index) => [field.key.trim(), values[index]]));

  return (
    <div className="pe-field">
      <h3>Form preview</h3>
      <p className="pe-subhint">Try sample values. Image selections stay in your browser for this preview.</p>
      {fields.map((field, index) => {
        const setValue = (value: string) => setDraftValues((current) => ({ ...current, [index]: value }));
        return (
          <label className="pe-field" key={index}>
            <span>{field.label || `Field ${index + 1}`}{field.required ? " *" : ""}</span>
            {field.type === "dropdown" ? (
              <select value={values[index]} onChange={(event) => setValue(event.target.value)}>
                <option value="">Select an option</option>
                {[...new Set((field.options ?? []).map((option) => option.trim()).filter(Boolean))].map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            ) : field.type === "image" ? (
              <>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) => setValue(event.target.files?.[0]?.name ?? field.default ?? "")}
                />
                {values[index] && <small>{values[index]}</small>}
              </>
            ) : (
              <input
                type={field.type}
                value={field.type === "color" ? values[index] || "#000000" : values[index]}
                onChange={(event) => setValue(event.target.value)}
              />
            )}
          </label>
        );
      })}
      <button type="button" className="pe-btn" onClick={() => setSubmitted(true)}>Render preview</button>
      {submitted && (missingRequired ? (
        <p role="alert">Fill in the required fields to render the template.</p>
      ) : (
        <>
          <label htmlFor="pe-rendered-template">Rendered prompt</label>
          <textarea id="pe-rendered-template" rows={5} readOnly value={replaceVariables(form.template_content, replacements)} />
          {form.negative_prompt && (
            <>
              <label htmlFor="pe-rendered-negative">Rendered negative prompt</label>
              <textarea id="pe-rendered-negative" rows={3} readOnly value={replaceVariables(form.negative_prompt, replacements)} />
            </>
          )}
        </>
      ))}
    </div>
  );
}

export function PromptCustomizationBuilder({ form, errors, disabled, onChange }: {
  form: PromptFormState;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (fields: CustomizationField[]) => void;
}) {
  const fields = form.customization_fields;
  const schemaErrors = Object.entries(errors).filter(([key]) => key.startsWith("customization_schema"));
  const variables = [...new Set(
    Array.from(`${form.template_content}\n${form.negative_prompt}`.matchAll(/\{\{([^{}]*)\}\}/g), (match) => match[1].trim()),
  )];
  const unbound = variables.filter((variable) => !fields.some((field) => field.key.trim() === variable));

  function update(index: number, patch: Partial<CustomizationField>) {
    onChange(fields.map((field, position) => position === index ? { ...field, ...patch } : field));
  }

  function move(index: number, direction: number) {
    const next = [...fields];
    const [field] = next.splice(index, 1);
    next.splice(index + direction, 0, field);
    onChange(next);
  }

  return (
    <section className="pe-card" aria-labelledby="pe-customization-heading">
      <div className="pe-card-head">
        <h2 id="pe-customization-heading">Customization fields</h2>
        <button
          type="button"
          className="pe-btn"
          disabled={disabled || fields.length >= 30}
          onClick={() => onChange([...fields, {
            key: unbound.find((key) => /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(key)) ?? "",
            label: "",
            type: "text",
            required: false,
            default: "",
          }])}
        >
          Add field
        </button>
      </div>
      <p className="pe-subhint">Use each field key in the template as {"{{key}}"}.</p>
      {unbound.length > 0 && <p className="pe-subhint">Unbound variables: {unbound.map((name) => name || "(empty)").join(", ")}</p>}
      {schemaErrors.map(([key, message]) => <p className="pe-error" role="alert" key={key}>{message}</p>)}
      {fields.map((field, index) => (
        <fieldset className="pe-card" disabled={disabled} key={index}>
          <legend>{field.label || `Field ${index + 1}`}</legend>
          <div className="pe-two-col">
            <label className="pe-field">Label
              <input value={field.label} maxLength={100} onChange={(event) => update(index, { label: event.target.value })} />
            </label>
            <label className="pe-field">Field key
              <input value={field.key} maxLength={64} onChange={(event) => update(index, { key: event.target.value })} />
            </label>
            <label className="pe-field">Type
              <select value={field.type} onChange={(event) => update(index, {
                type: event.target.value as CustomizationType, default: "", options: [],
              })}>
                {CUSTOMIZATION_TYPES.map((type) => <option key={type} value={type}>{typeLabels[type]}</option>)}
              </select>
            </label>
            <label className="pe-field">{field.type === "image" ? "Default HTTPS image URL" : "Default value"}
              <input
                type={field.type === "date" ? "date" : "text"}
                placeholder={field.type === "color" ? "#3366cc" : undefined}
                value={field.default ?? ""}
                maxLength={2048}
                onChange={(event) => update(index, { default: event.target.value })}
              />
            </label>
          </div>
          {field.type === "dropdown" && (
            <label className="pe-field">Options (one per line)
              <textarea rows={3} value={(field.options ?? []).join("\n")} onChange={(event) => update(index, { options: event.target.value.split("\n") })} />
            </label>
          )}
          <label className="pe-toggle-row">
            <input type="checkbox" checked={field.required} onChange={(event) => update(index, { required: event.target.checked })} />
            <span>Required</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="pe-btn" disabled={index === 0} onClick={() => move(index, -1)}>Move up</button>
            <button type="button" className="pe-btn" disabled={index === fields.length - 1} onClick={() => move(index, 1)}>Move down</button>
            <button type="button" className="pe-btn" onClick={() => onChange(fields.filter((_, position) => position !== index))}>Remove field</button>
          </div>
        </fieldset>
      ))}
      {fields.length > 0 && <CustomizationPreview form={form} key={JSON.stringify(fields)} />}
    </section>
  );
}
