<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Canonical Roles
    |--------------------------------------------------------------------------
    |
    | These roles are seeded idempotently and are treated as system roles.
    | They are never deleted through the admin panel.
    |
    */

    'roles' => [
        'super_admin' => 'Super Admin',
        'admin' => 'Admin',
        'editor' => 'Editor',
        'user' => 'User',
    ],

    'system_roles' => [
        'Super Admin',
        'Admin',
        'Editor',
        'User',
    ],

    'protected_roles' => [
        'Super Admin',
        'User',
    ],

    'super_admin_role' => 'Super Admin',
    'customer_role' => 'User',
    'admin_access_permission' => 'admin.access',

    /*
    |--------------------------------------------------------------------------
    | Permission Groups
    |--------------------------------------------------------------------------
    |
    | Each group maps to a module in the admin panel. The order here is the
    | order shown in the permission matrix.
    |
    */

    'permission_groups' => [
        'Access' => [
            'admin.access' => 'Access the admin panel',
            'dashboard.view' => 'View the admin dashboard',
        ],
        'Customers' => [
            'users.view' => 'View customers',
            'users.create' => 'Create customers',
            'users.update' => 'Update customers',
            'users.delete' => 'Delete customers',
        ],
        'Administrators' => [
            'admins.view' => 'View administrators',
            'admins.create' => 'Create administrators',
            'admins.update' => 'Update administrators',
            'admins.delete' => 'Delete administrators',
        ],
        'Roles & Permissions' => [
            'roles.view' => 'View roles',
            'roles.create' => 'Create roles',
            'roles.update' => 'Update roles',
            'roles.delete' => 'Delete roles',
            'permissions.manage' => 'Manage permissions',
        ],
        'Categories' => [
            'categories.view' => 'View categories',
            'categories.create' => 'Create categories',
            'categories.edit' => 'Edit categories',
            'categories.delete' => 'Delete categories',
            'categories.restore' => 'Restore deleted categories',
            'categories.reorder' => 'Reorder categories',
            'categories.manage-status' => 'Activate or deactivate categories',
            'categories.manage-featured' => 'Change featured categories',
        ],
        'Prompts' => [
            'prompts.view' => 'View prompts',
            'prompts.create' => 'Create prompts',
            'prompts.edit' => 'Edit prompts',
            'prompts.delete' => 'Delete prompts',
            'prompts.restore' => 'Restore deleted prompts',
            'prompts.publish' => 'Publish prompts',
            'prompts.archive' => 'Archive prompts',
            'prompts.duplicate' => 'Duplicate prompts',
            'prompts.reorder' => 'Reorder prompts',
            'prompts.manage-featured' => 'Change featured prompts',
            'prompts.manage-trending' => 'Change trending prompts',
            'prompts.manage-access' => 'Manage free and premium prompt access',
            'prompts.manage-images' => 'Manage prompt preview images',
            'prompts.view-versions' => 'View prompt versions',
            'prompts.restore-versions' => 'Restore historical prompt versions',
        ],
        'Tags' => [
            'tags.view' => 'View tags',
            'tags.create' => 'Create tags',
            'tags.edit' => 'Edit tags',
            'tags.delete' => 'Delete tags',
            'tags.restore' => 'Restore deleted tags',
            'tags.reorder' => 'Reorder tags',
            'tags.manage-status' => 'Activate or deactivate tags',
        ],
        'Media' => [
            'media.view' => 'View media',
            'media.upload' => 'Upload media',
            'media.delete' => 'Delete media',
        ],
        'Monetization' => [
            'subscriptions.manage' => 'Manage subscriptions',
            'transactions.view' => 'View transactions',
        ],
        'System' => [
            'reports.view' => 'View reports',
            'settings.manage' => 'Manage settings',
            'activity-logs.view' => 'View activity logs',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Default Role Permissions
    |--------------------------------------------------------------------------
    |
    | Super Admin always receives every permission. The User (customer) role
    | intentionally receives none.
    |
    */

    'role_permissions' => [
        'Admin' => [
            'admin.access',
            'dashboard.view',
            'users.view',
            'users.create',
            'users.update',
            'users.delete',
            'categories.view',
            'categories.create',
            'categories.edit',
            'categories.delete',
            'categories.restore',
            'categories.reorder',
            'categories.manage-status',
            'categories.manage-featured',
            'prompts.view',
            'prompts.create',
            'prompts.edit',
            'prompts.delete',
            'prompts.restore',
            'prompts.publish',
            'prompts.archive',
            'prompts.duplicate',
            'prompts.reorder',
            'prompts.manage-featured',
            'prompts.manage-trending',
            'prompts.manage-access',
            'prompts.manage-images',
            'prompts.view-versions',
            'prompts.restore-versions',
            'tags.view',
            'tags.create',
            'tags.edit',
            'tags.delete',
            'tags.restore',
            'tags.reorder',
            'tags.manage-status',
            'media.view',
            'media.upload',
            'media.delete',
            'reports.view',
            'activity-logs.view',
        ],
        'Editor' => [
            'admin.access',
            'dashboard.view',
            'categories.view',
            'categories.create',
            'categories.edit',
            'prompts.view',
            'prompts.create',
            'prompts.edit',
            'prompts.duplicate',
            'prompts.manage-images',
            'prompts.view-versions',
            'tags.view',
            'tags.create',
            'tags.edit',
            'media.view',
            'media.upload',
            'media.delete',
        ],
        'User' => [],
    ],
];
