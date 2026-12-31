<?php

namespace App\Enums;

enum PromptAccessType: string
{
    case Free = 'free';
    case Premium = 'premium';

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_map(fn (self $case) => $case->value, self::cases());
    }

    public function label(): string
    {
        return match ($this) {
            self::Free => 'Free',
            self::Premium => 'Premium',
        };
    }
}
