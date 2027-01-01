<?php

namespace App\Http\Controllers\Api;

use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Intervention\Image\ImageManager;
use Throwable;

class MediaController
{
    private function owned(Request $request): Builder
    {
        return DB::table('customer_media')->where('user_id', $request->user()->id);
    }

    private function lockOwner(Request $request): void
    {
        DB::table('users')->where('id', $request->user()->id)->lockForUpdate()->firstOrFail();
    }

    public function index(Request $request)
    {
        return response()->json([
            'items' => $this->owned($request)->orderBy('position')->get(['id', 'name', 'role']),
            'brand' => DB::table('brand_profiles')->where('user_id', $request->user()->id)->first(['name', 'cta', 'logo_id', 'primary_color', 'secondary_color']),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function saveBrand(Request $request)
    {
        $data = $request->validate([
            'name' => 'present|nullable|string|max:100',
            'cta' => 'present|nullable|string|max:200',
            'primary_color' => ['required', 'regex:/^#[a-fA-F0-9]{6}$/D'],
            'secondary_color' => ['required', 'regex:/^#[a-fA-F0-9]{6}$/D'],
            'logo_id' => 'present|nullable|integer|min:1',
        ]);
        DB::transaction(function () use ($request, $data) {
            $this->lockOwner($request);
            if ($data['logo_id'] !== null && ! $this->owned($request)->where('role', 'logo')->where('id', $data['logo_id'])->exists()) {
                throw ValidationException::withMessages(['logo_id' => 'Select a logo from your library.']);
            }
            DB::table('brand_profiles')->updateOrInsert(['user_id' => $request->user()->id], $data);
        });

        return response()->noContent();
    }

    public function store(Request $request)
    {
        $data = $request->validate(['role' => 'required|in:logo,photo', 'file' => 'required|file|max:2048|mimes:png,jpg,jpeg,webp|dimensions:max_width=4096,max_height=4096']);
        $file = $data['file'];
        try {
            $image = ImageManager::gd(decodeAnimation: false)->read($file->path());
        } catch (Throwable) {
            throw ValidationException::withMessages(['file' => 'Unable to decode image.']);
        }

        $path = (string) Str::uuid();
        $disk = Storage::disk('media');
        try {
            $disk->put("$path/download.webp", (string) $image->toWebp(90));
            $image->scaleDown(width: 320, height: 320);
            $disk->put("$path/thumbnail.webp", (string) $image->toWebp(85));

            $item = DB::transaction(function () use ($request, $path, $file, $data) {
                $this->lockOwner($request);
                $owned = $this->owned($request);
                if ($owned->count() >= 50) {
                    throw ValidationException::withMessages(['file' => 'Your library is full (50 images).']);
                }
                $name = Str::limit(Str::slug(pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME)) ?: $data['role'], 60, '').'-'.substr($path, 0, 8).'.webp';
                $id = DB::table('customer_media')->insertGetId(['user_id' => $request->user()->id, 'position' => $owned->max('position') + 1, 'role' => $data['role'], 'name' => $name, 'path' => $path]);

                return ['id' => $id, 'name' => $name, 'role' => $data['role']];
            });
        } catch (Throwable $e) {
            $disk->deleteDirectory($path);
            throw $e;
        }

        return response()->json($item, 201);
    }

    public function reorder(Request $request)
    {
        $ids = $request->validate(['ids' => 'required|array|list|max:50', 'ids.*' => 'integer|distinct|min:1'])['ids'];
        DB::transaction(function () use ($request, $ids) {
            $this->lockOwner($request);
            $current = $this->owned($request)->pluck('id')->all();
            if (count($ids) !== count($current) || array_diff($current, $ids)) {
                abort(409, 'Library changed. Refresh and try again.');
            }
            foreach ($ids as $pos => $id) {
                $this->owned($request)->where('id', $id)->update(['position' => $pos]);
            }
        });

        return response()->noContent();
    }

    public function read(Request $request, string $id, string $variant)
    {
        $item = $this->owned($request)->where('id', $id)->firstOrFail();

        return Storage::disk('media')->response("$item->path/$variant.webp", $item->name, ['Cache-Control' => 'private, no-store', 'Content-Type' => 'image/webp', 'X-Content-Type-Options' => 'nosniff'], $variant === 'download' ? 'attachment' : 'inline');
    }

    public function destroy(Request $request, string $id)
    {
        $path = DB::transaction(function () use ($request, $id) {
            $this->lockOwner($request);
            $query = $this->owned($request)->where('id', $id);
            $item = $query->firstOrFail();
            $query->delete();

            return $item->path;
        });
        Storage::disk('media')->deleteDirectory($path);

        return response()->noContent();
    }
}
