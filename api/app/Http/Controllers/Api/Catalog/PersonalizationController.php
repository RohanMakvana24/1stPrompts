<?php

namespace App\Http\Controllers\Api\Catalog;

use App\Models\Prompt;
use App\Services\PersonalizationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PersonalizationController
{
    public const RULES = [
        'version' => 'required|integer',
        'values' => 'sometimes|array|max:30',
        'values.*' => 'nullable|string|max:2048',
        'media' => 'sometimes|array|max:30',
        'media.*' => 'integer|min:1',
    ];

    public function __construct(private PersonalizationService $service) {}

    private function drafts(Request $request, int $id)
    {
        return DB::table('personalization_drafts')->where('user_id', $request->user()->id)->where('prompt_id', $id);
    }

    public function index(Request $request, int $id)
    {
        $prompt = Prompt::visibleToPublic()->findOrFail($id);
        $this->service->authorize($prompt, $request->user(), $prompt->published_version_id);
        $items = $this->drafts($request, $id)->orderByDesc('updated_at')->get()->map(fn ($row) => [
            'id' => $row->id, 'name' => $row->name, 'revision' => $row->revision, 'version' => $row->prompt_version_id,
            'inputs' => json_decode($row->inputs),
        ]);

        return response()->json($items)->header('Cache-Control', 'private, no-store');
    }

    public function preview(Request $request, int $id)
    {
        $input = $request->validate(self::RULES);
        $prompt = Prompt::visibleToPublic()->findOrFail($id);
        $this->service->authorize($prompt, $request->user(), $input['version']);
        $result = $this->service->render($prompt, $request->user(), $input, true);

        return response()->json(['text' => $result['text'], 'missing' => $result['missing']])->header('Cache-Control', 'private, no-store');
    }

    public function save(Request $request, int $id)
    {
        $input = $request->validate(self::RULES + ['name' => 'required|string|max:100', 'draft_id' => 'nullable|integer', 'revision' => 'required_with:draft_id|integer']);

        return DB::transaction(function () use ($request, $id, $input) {
            $user = $request->user();
            DB::table('users')->where('id', $user->id)->lockForUpdate()->firstOrFail();
            $prompt = Prompt::visibleToPublic()->lockForUpdate()->findOrFail($id);
            $this->service->authorize($prompt, $user, $input['version']);
            $this->service->render($prompt, $user, $input, true);
            $query = $this->drafts($request, $id);
            $data = ['name' => $input['name'], 'inputs' => json_encode(['values' => $input['values'] ?? [], 'media' => $input['media'] ?? []], JSON_THROW_ON_ERROR), 'updated_at' => now()];
            if (isset($input['draft_id'])) {
                $draft = $query->where('id', $input['draft_id'])->firstOrFail();
                abort_if((int) $draft->revision !== (int) $input['revision'] || $draft->prompt_version_id != $input['version'], 409, 'Draft changed. Reload before editing.');
                $query->update($data + ['revision' => $draft->revision + 1]);
                $key = $draft->id;
            } else {
                abort_if($query->count() >= 30, 422, 'Delete a draft before adding another.');
                $key = DB::table('personalization_drafts')->insertGetId($data + ['user_id' => $user->id, 'prompt_id' => $id, 'prompt_version_id' => $input['version'], 'created_at' => now()]);
            }

            return response()->json(['id' => $key]);
        });
    }

    public function delete(Request $request, int $id, int $draft)
    {
        $revision = $request->validate(['revision' => 'required|integer'])['revision'];
        abort_unless($this->drafts($request, $id)->where('id', $draft)->where('revision', $revision)->delete(), 409, 'Draft changed. Reload the list.');

        return response()->noContent();
    }
}
