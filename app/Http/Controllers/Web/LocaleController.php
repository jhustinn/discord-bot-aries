<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Http\Middleware\SetLocale;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class LocaleController extends Controller
{
    public function update(Request $request)
    {
        $validated = $request->validate([
            'locale' => ['required', 'string', Rule::in(SetLocale::SUPPORTED)],
        ]);

        $locale = $validated['locale'];
        $request->session()->put('locale', $locale);

        return back()->withCookie(
            cookie('app_locale', $locale, 60 * 24 * 365, '/', null, null, false)
        );
    }
}
