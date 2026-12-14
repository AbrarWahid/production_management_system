<!DOCTYPE html>
<html lang="id" data-surface="{{ str_ends_with($page['component'], '/Print') ? 'document' : 'app' }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="color-scheme" content="light">

        <title inertia>{{ config('app.name', 'Production Management') }}</title>

        <!-- Scripts -->
        @routes
        @viteReactRefresh
        @vite(['resources/js/app.jsx', "resources/js/Pages/{$page['component']}.jsx"])
        @inertiaHead
    </head>
    <body class="font-sans antialiased bg-background text-foreground selection:bg-primary selection:text-primary-foreground">
        @inertia
    </body>
</html>
