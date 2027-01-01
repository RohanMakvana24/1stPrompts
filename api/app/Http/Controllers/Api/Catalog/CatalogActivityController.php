<?php

namespace App\Http\Controllers\Api\Catalog;

use App\Http\Controllers\Controller;
use App\Models\Prompt;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class CatalogActivityController extends Controller
{
    private function today(int $userId): int
    {
        return DB::table('catalog_copies')->where('user_id', $userId)
            ->where('created_at', '>=', now('Asia/Kolkata')->startOfDay()->utc())->count();
    }

    public function index(Request $request)
    {
        $user = $request->user();
        $visible = Prompt::visibleToPublic()->select('prompts.id');
        $copies = DB::table('catalog_copies as c')->join('prompts as p', 'p.id', '=', 'c.prompt_id')
            ->join('categories as cat', 'cat.id', '=', 'p.category_id')
            ->where('c.user_id', $user->id)->whereIn('p.id', $visible);
        if ($user->plan !== 'pro') {
            $copies->where('c.was_premium', false)->where('p.access_type', 'free');
        }

        return response()->json([
            'favorites' => DB::table('catalog_favorites')->where('user_id', $user->id)
                ->whereIn('prompt_id', $visible)->pluck('prompt_id')->map(fn ($id) => (string) $id),
            'total' => (clone $copies)->count(),
            'remaining' => max(0, 2 - $this->today($user->id)),
            'history' => $copies->orderByDesc('c.id')->limit(40)->get(['c.id', 'c.prompt_id', 'c.created_at', 'c.rendered_text', 'p.title', 'p.slug', 'p.aspect_ratio', 'cat.name'])
                ->map(fn ($row) => [
                    'id' => (string) $row->id, 'promptId' => (string) $row->prompt_id,
                    'promptSlug' => $row->slug, 'promptTitle' => $row->title, 'category' => $row->name,
                    'aspectRatio' => $row->aspect_ratio ?? '1:1', 'copiedAt' => Carbon::parse($row->created_at)->toISOString(),
                    'promptText' => $row->rendered_text, 'source' => 'library',
                ]),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function favorite(Request $request, int $id)
    {
        $key = ['user_id' => $request->user()->id, 'prompt_id' => $id];
        if ($request->isMethod('delete')) {
            DB::table('catalog_favorites')->where($key)->delete();
        } else {
            Prompt::visibleToPublic()->findOrFail($id);
            DB::table('catalog_favorites')->insertOrIgnore($key);
        }

        return response()->noContent();
    }

    public function copy(Request $request, int $id)
    {
        $input = $request->validate(['version' => 'required|integer', 'history_id' => 'nullable|integer', 'values' => 'sometimes|array|max:30', 'values.*' => 'nullable|string|max:2048']);

        return DB::transaction(function () use ($request, $id, $input) {
            $user = User::lockForUpdate()->findOrFail($request->user()->id);
            $prompt = Prompt::visibleToPublic()->lockForUpdate()->findOrFail($id);
            $premium = $prompt->access_type->value === 'premium';
            abort_if($premium && $user->plan !== 'pro', 403, 'A Pro plan is required for this prompt.');
            abort_if((int) $input['version'] !== (int) $prompt->published_version_id, 409, 'A new version was published. Refresh the prompt.');
            $remaining = 2 - $this->today($user->id);
            abort_if($user->plan !== 'pro' && $remaining <= 0, 429, 'Daily free copies used.');

            $version = $prompt->publishedVersion;
            $text = $version->template_content;
            $versionId = $version->id;
            if (isset($input['history_id'])) {
                $history = DB::table('catalog_copies')->where('id', $input['history_id'])
                    ->where('prompt_id', $id)->where('user_id', $user->id)->first();
                abort_unless($history, 404);
                abort_if($history->was_premium && $user->plan !== 'pro', 403);
                $text = $history->rendered_text;
                $versionId = $history->prompt_version_id;
                $premium = $premium || $history->was_premium;
            } elseif ($prompt->allow_customization && $prompt->prompt_type->value === 'customizable') {
                $values = $input['values'] ?? [];
                $resolved = [];
                foreach ($version->customization_schema['fields'] ?? [] as $field) {
                    $key = $field['key'];
                    $value = array_key_exists($key, $values) ? $values[$key] : ($field['default'] ?? null);
                    $rules = [$field['required'] ? 'required' : 'nullable', 'string', 'max:2048'];
                    $rules[] = match ($field['type']) {
                        'dropdown' => Rule::in($field['options']),
                        'date' => 'date_format:Y-m-d',
                        'color' => 'regex:/^#[a-f0-9]{6}$/iD',
                        default => 'string',
                    };
                    $validator = Validator::make([$key => $value], [$key => $rules]);
                    if ($validator->fails()) {
                        throw ValidationException::withMessages([$key => $validator->errors()->first($key)]);
                    }
                    $resolved[$key] = $value ?? '';
                }
                if (filled($version->negative_prompt)) {
                    $text .= "\n\nNegative prompt\n".$version->negative_prompt;
                }
                $text = preg_replace_callback('/\{\{([^{}]*)\}\}/u', fn ($m) => $resolved[trim($m[1])] ?? '', $text);
            }
            DB::table('catalog_copies')->insert([
                'user_id' => $user->id, 'prompt_id' => $id, 'prompt_version_id' => $versionId,
                'rendered_text' => $text, 'was_premium' => $premium, 'created_at' => now(),
            ]);
            DB::table('prompts')->where('id', $prompt->id)->increment('copy_count');

            return response()->json(['text' => $text, 'remaining' => max(0, $remaining - 1)])->header('Cache-Control', 'private, no-store');
        });
    }
}
