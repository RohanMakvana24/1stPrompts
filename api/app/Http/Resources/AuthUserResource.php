<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;

/**
 * @mixin User
 */
class AuthUserResource extends UserResource
{
    public function toArray(Request $request): array
    {
        $data = parent::toArray($request);

        $data['permissions'] = $this->resource
            ->getAllPermissions()
            ->pluck('name')
            ->unique()
            ->values()
            ->all();

        // Identity mapping used only to locate legacy Supabase-owned records.
        $data['external_auth_id'] = $this->resource->external_auth_id;
        $data['external_auth_provider'] = $this->resource->external_auth_provider;

        // The customer can see the connected Google email on their own
        // profile. Provider IDs and tokens are never exposed.
        $data['google_email'] = $this->resource->hasGoogleConnection()
            ? $this->resource->google_email
            : null;

        return $data;
    }
}
