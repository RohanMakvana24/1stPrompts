<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('title', '1stPrompt')</title>
</head>
<body style="margin:0;padding:0;background-color:#ffffff;">
    @php
        $brandBlue = config('mail.brand.blue', '#0038FF');
        $brandName = config('mail.brand.name', '1stPrompt');
        $logoUrl = config('mail.brand.logo_url');
        $frontendUrl = rtrim((string) config('app.frontend_url', ''), '/');
        $font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
    @endphp
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#ffffff;margin:0;padding:0;">
        <tr>
            <td align="center" style="padding:32px 16px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;margin:0 auto;">
                    <tr>
                        <td style="padding:0 0 20px 0;text-align:left;">
                            @if ($logoUrl)
                                <a href="{{ $frontendUrl }}" style="text-decoration:none;">
                                    <img src="{{ $logoUrl }}" alt="{{ $brandName }}" height="40" style="display:block;height:40px;width:auto;border:0;outline:none;text-decoration:none;">
                                </a>
                            @else
                                <span style="font-size:22px;font-weight:800;letter-spacing:-0.04em;color:{{ $brandBlue }};{{ $font }}">{{ $brandName }}</span>
                            @endif
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:32px;border:1px solid #E4E4E7;border-radius:16px;background-color:#ffffff;color:#09090B;{{ $font }}font-size:15px;line-height:1.6;">
                            @yield('content')
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:24px 8px 0 8px;color:#71717A;{{ $font }}font-size:12px;line-height:1.6;text-align:left;">
                            <p style="margin:0 0 8px;">You received this email because an account at {{ $brandName }} was created or updated.</p>
                            <p style="margin:0;">{{ $brandName }} · AI social media prompts for small businesses.</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
