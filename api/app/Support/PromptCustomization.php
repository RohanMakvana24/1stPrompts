<?php

namespace App\Support;

use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

final class PromptCustomization
{
    public static function rules(): array
    {
        return [
            'customization_schema' => ['sometimes', 'nullable', 'array:fields'],
            'customization_schema.fields' => ['required_with:customization_schema', 'array', 'list', 'max:30'],
            'customization_schema.fields.*' => ['required', 'array:key,label,type,required,default,options'],
            'customization_schema.fields.*.key' => ['required', 'string', 'max:64', 'distinct:strict', 'regex:/^[A-Za-z_][A-Za-z0-9_]*$/D'],
            'customization_schema.fields.*.label' => ['required', 'string', 'max:100'],
            'customization_schema.fields.*.type' => ['required', 'in:text,image,color,date,dropdown'],
            'customization_schema.fields.*.required' => ['required', 'boolean'],
            'customization_schema.fields.*.default' => ['nullable', 'string', 'max:2048'],
            'customization_schema.fields.*.options' => ['sometimes', 'array', 'list', 'max:50'],
            'customization_schema.fields.*.options.*' => ['required', 'string', 'max:100'],
        ];
    }

    public static function validate(?array $schema, ?string $template = null, ?string $negativePrompt = null): void
    {
        Validator::make(['customization_schema' => $schema], self::rules())->validate();
        $fields = $schema['fields'] ?? [];
        $errors = [];

        foreach ($fields as $index => $field) {
            $path = "customization_schema.fields.$index";
            $options = $field['options'] ?? [];
            $default = $field['default'] ?? null;
            if ($field['type'] === 'dropdown' && ($options === [] || $options !== array_values(array_unique($options)))) {
                $errors["$path.options"] = 'Provide at least one dropdown option and remove duplicates.';
            }
            if ($field['type'] !== 'dropdown' && $options !== []) {
                $errors["$path.options"] = 'Options are supported on dropdown fields.';
            }
            if ($default !== null && ! self::validDefault($field['type'], $default, $options)) {
                $errors["$path.default"] = 'Use a default value that matches the field type.';
            }
        }

        if ($template !== null) {
            if ($fields === []) {
                $errors['customization_schema'] = 'Add at least one customization field before publishing.';
            }
            preg_match_all('/\{\{([^{}]*)\}\}/u', $template."\n".$negativePrompt, $matches);
            $variables = array_unique(array_map('trim', $matches[1]));
            $keys = array_column($fields, 'key');
            if (array_diff($variables, $keys) !== []) {
                $errors['template_content'] = 'Every {{variable}} in the templates needs a matching field key.';
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    private static function validDefault(string $type, string $value, array $options): bool
    {
        return match ($type) {
            'image' => str_starts_with($value, 'https://') && filter_var($value, FILTER_VALIDATE_URL) !== false,
            'color' => preg_match('/^#[0-9a-f]{6}$/iD', $value) === 1,
            'date' => preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $value, $parts) === 1
                && checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1]),
            'dropdown' => in_array($value, $options, true),
            default => true,
        };
    }
}
