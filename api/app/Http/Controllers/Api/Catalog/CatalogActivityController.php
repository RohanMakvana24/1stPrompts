<?php

namespace App\Http\Controllers\Api\Catalog;

use App\Http\Controllers\Controller;
use App\Models\Prompt;
use App\Models\User;
use App\Services\PersonalizationService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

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
            'remaining' => $this->remaining($user->id),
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

    private function remaining(int $userId): ?int
    {
        if (config('app.env') === 'local' && config('app.unlimited_local_copies')) {
            return null;
        }

        return max(0, 2 - $this->today($userId));
    }

    public function copy(Request $request, int $id, PersonalizationService $service)
    {
        $input = $request->validate(PersonalizationController::RULES + [
            'history_id' => 'nullable|integer',
            'request_key' => 'nullable|uuid',
            'share_links' => 'sometimes|boolean',
            'consent' => $request->boolean('share_links') ? 'required|accepted' : 'sometimes|boolean',
        ]);

        return DB::transaction(function () use ($request, $id, $input, $service) {
            $user = User::lockForUpdate()->findOrFail($request->user()->id);
            $prompt = Prompt::visibleToPublic()->lockForUpdate()->findOrFail($id);
            $service->authorize($prompt, $user, $input['version']);
            $premium = $prompt->access_type->value === 'premium';
            $remaining = $this->remaining($user->id);
            $key = $input['request_key'] ?? null;
            $prior = $key ? DB::table('catalog_copies')->where('user_id', $user->id)->where('request_key', $key)->first() : null;
            $version = $prompt->publishedVersion;
            $versionId = $version->id;
            $text = $version->template_content;
            $assets = [];
            if (isset($input['history_id'])) {
                $history = DB::table('catalog_copies')->where('id', $input['history_id'])->where('prompt_id', $id)->where('user_id', $user->id)->first();
                abort_unless($history, 404);
                abort_if($history->was_premium && $user->plan !== 'pro', 403);
                $text = $history->rendered_text;
                $versionId = $history->prompt_version_id;
                $premium = $premium || $history->was_premium;
                $ids = json_decode($history->media_ids ?? '[]', true);
                $owned = $service->ownedMedia($user->id, $ids);
                foreach ($ids as $mediaId) {
                    $assets[] = $owned[$mediaId];
                }
            } elseif ($prompt->allow_customization && $prompt->prompt_type->value === 'customizable') {
                $rendered = $service->render($prompt, $user, $input);
                $text = $rendered['text'];
                $assets = $rendered['assets'];
            }
            $mediaIds = array_values(array_map(fn ($asset) => $asset->id, $assets));
            $hash = hash('sha256', json_encode([$id, $versionId, $text, $mediaIds, $input['history_id'] ?? null], JSON_THROW_ON_ERROR));
            if ($prior) {
                abort_unless($prior->input_hash === $hash, 409, 'Copy request changed. Start a new copy.');
            } else {
                abort_if($user->plan !== 'pro' && $remaining === 0, 429, 'Daily free copies used.');
                DB::table('catalog_copies')->insert([
                    'user_id' => $user->id, 'prompt_id' => $id, 'prompt_version_id' => $versionId,
                    'rendered_text' => $text, 'was_premium' => $premium, 'created_at' => now(),
                    'request_key' => $key, 'input_hash' => $hash, 'media_ids' => json_encode($mediaIds),
                ]);
                DB::table('prompts')->where('id', $prompt->id)->increment('copy_count');
                if ($remaining !== null && $remaining > 0) {
                    $remaining--;
                }
            }
            $cover = null;
            if ($prompt->slug === 'pizza-hut-offer' && $request->boolean('share_links') && $assets && $versionId == $version->id) {
                $cover = $version->publicCover;
                abort_unless($cover && $cover->disk === config('prompt-images.preview_disk'), 409, 'The poster reference is unavailable.');
            }
            $result = $service->deliver($text, $assets, $request->boolean('share_links'), $cover);

            return response()->json($result + ['remaining' => $remaining])->header('Cache-Control', 'private, no-store');
        });
    }
}
