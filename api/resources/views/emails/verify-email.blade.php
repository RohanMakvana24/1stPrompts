@extends('emails.layout')

@section('title', 'Verify your email — 1stPrompt')

@section('content')
    @php $brandBlue = config('mail.brand.blue', '#0038FF'); @endphp
    <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;font-weight:700;color:#09090B;">Verify your email</h1>
    <p style="margin:0 0 12px 0;">Hi {{ $user->name }},</p>
    <p style="margin:0 0 20px 0;">Thanks for creating your 1stPrompt account. Confirm your email address to activate your account.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px 0;">
        <tr>
            <td align="center" bgcolor="{{ $brandBlue }}" style="border-radius:999px;">
                <a href="{{ $url }}" style="display:inline-block;padding:14px 30px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">Verify My Email</a>
            </td>
        </tr>
    </table>
    <p style="margin:0 0 12px 0;font-size:13px;color:#52525B;">This verification link expires in {{ $expiresInMinutes }} minutes and can be used only once.</p>
    <p style="margin:0 0 8px 0;font-size:12px;color:#71717A;">If the button does not work, copy and open this link in your browser:</p>
    <p style="margin:0 0 20px 0;font-size:12px;line-height:1.5;word-break:break-all;">
        <a href="{{ $url }}" style="color:{{ $brandBlue }};">{{ $url }}</a>
    </p>
    <p style="margin:0;font-size:12px;color:#71717A;">If you did not create a 1stPrompt account, you can ignore this email.</p>
@endsection
