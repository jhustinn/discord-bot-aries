<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Guests are redirected from the dashboard to the sign-in page.
     */
    public function test_the_application_redirects_guests_to_signin(): void
    {
        $response = $this->get('/');

        $response->assertRedirect('/signin');
    }
}
