<?php

namespace App\Console\Commands;

use App\Models\Category;
use App\Models\Prompt;
use App\Models\User;
use App\Services\PromptImageService;
use App\Services\PromptService;
use App\Services\TaxonomyCache;
use Illuminate\Console\Command;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class InstallPizzaOffer extends Command
{
    protected $signature = 'catalog:install-pizza {actor : Admin email} {--master : Install the text-only pizza poster} {--logo-only : Install the Pizza Hut logo replacement poster}';

    protected $description = 'Install a Pizza Offer in the restaurant catalog once';

    public function handle(PromptService $prompts, PromptImageService $images, TaxonomyCache $cache): int
    {
        $actor = User::where('email', $this->argument('actor'))->where('is_active', true)->firstOrFail();
        Gate::forUser($actor)->authorize('create', Prompt::class);
        $master = $this->option('master');
        $poster = $master || $this->option('logo-only');
        $slug = $master ? 'pizza-master-poster' : ($poster ? 'pizza-hut-offer' : 'pizza-offer');
        if (Prompt::withTrashed()->where('slug', $slug)->exists()) {
            $this->info('Pizza Offer already exists.');

            return self::SUCCESS;
        }
        $category = Category::where('slug', 'restaurant')->where('is_active', true)->firstOrFail();
        $english = <<<'TEXT'
Create a 1080 × 1350 (4:5) pizza promotion. Use warm side lighting, a crisp crust and space above the pizza for a bold headline. Use the brand color {{brand_color}} for accents and high-contrast lettering.
[[Use the original logo in the top corner without redrawing it — {{brand_logo}}]]
[[Use the supplied pizza photo as the hero, preserving its toppings — {{product_photo}}]]
[[Supporting photo — {{photo_2}}]]
[[Supporting photo — {{photo_3}}]]

Print the following text exactly as supplied. Do not translate, invent prices, or add other text.
Business — {{business_name}}
Offer — {{offer}}
[[Product — {{product}}]]
[[Call to action — {{cta}}]]
[[Valid until — {{valid_until}}]]
[[Contact — {{contact}}]]
TEXT;
        $gujarati = <<<'TEXT'
પિઝાની જાહેરાત માટે 1080 × 1350 (4:5)નું પોસ્ટર બનાવો. બાજુથી હૂંફાળો પ્રકાશ આપો, પિઝાની કરકરી કિનારી દેખાડો અને ઉપર મોટી હેડલાઇન માટે જગ્યા રાખો. અક્ષરો સ્પષ્ટ વંચાય તેમ રાખો અને {{brand_color}} રંગનો ઉપયોગ કરો.
[[મૂળ લોગો બદલ્યા વગર ઉપરના ખૂણે મૂકો — {{brand_logo}}]]
[[મુખ્ય ચિત્રમાં આપેલો પિઝાનો ફોટો વાપરો અને ટૉપિંગ્સ યથાવત્ રાખો — {{product_photo}}]]
[[વધારાનો ફોટો — {{photo_2}}]]
[[વધારાનો ફોટો — {{photo_3}}]]

નીચેનું લખાણ આપ્યા પ્રમાણે જ છાપો. અનુવાદ કરશો નહીં. વધારાની કિંમત કે લખાણ ઉમેરશો નહીં.
વ્યવસાય — {{business_name}}
ઓફર — {{offer}}
[[પ્રોડક્ટ — {{product}}]]
[[કાર્ય માટે સૂચના — {{cta}}]]
[[છેલ્લી તારીખ — {{valid_until}}]]
[[સંપર્ક — {{contact}}]]
TEXT;
        $fields = [
            ['key' => 'business_name', 'label' => 'Business name', 'type' => 'text', 'required' => true],
            ['key' => 'offer', 'label' => 'Exact offer text', 'type' => 'text', 'required' => true],
            ['key' => 'language', 'label' => 'Prompt language', 'type' => 'dropdown', 'required' => true, 'options' => ['English', 'Gujarati'], 'default' => 'English'],
            ['key' => 'brand_color', 'label' => 'Brand color', 'type' => 'color', 'required' => true, 'default' => '#dc2626'],
            ['key' => 'brand_logo', 'label' => 'Logo', 'type' => 'image', 'required' => false],
            ['key' => 'product_photo', 'label' => 'Main pizza photo', 'type' => 'image', 'required' => false],
            ['key' => 'photo_2', 'label' => 'Supporting photo 1', 'type' => 'image', 'required' => false],
            ['key' => 'photo_3', 'label' => 'Supporting photo 2', 'type' => 'image', 'required' => false],
            ['key' => 'product', 'label' => 'Product name', 'type' => 'text', 'required' => false],
            ['key' => 'cta', 'label' => 'Call to action', 'type' => 'text', 'required' => false],
            ['key' => 'valid_until', 'label' => 'Valid until', 'type' => 'date', 'required' => false],
            ['key' => 'contact', 'label' => 'Contact details', 'type' => 'text', 'required' => false],
        ];
        if ($master) {
            $fields = [];
            $english = <<<'TEXT'
Generate one finished, full-bleed vertical Pizza Hut advertisement, 1080 × 1350 pixels (4:5). Create all artwork from scratch. Return only the poster, edge to edge.

Art direction
Combine realistic restaurant food photography with bold vintage screen-printed graphics. Fill the upper background with deep crimson (#990509), darker burgundy rays radiating from the center behind the headline, subtle halftone dots and fine paper grain. Keep the food sharp and photographic.

Brand and headline
At the top center place a white rounded rectangle spanning 34% of the canvas width, from 2% to 15% of the height. Inside it center the red roof symbol above the black handwritten “Pizza Hut” wordmark. Leave white padding around the mark.
Stack two tightly spaced lines across the next 32% of the poster. Set “BUY 1” in warm ivory (#FFF0C0) at about 56% canvas width. Directly below, set “GET 1 FREE” in golden yellow (#FFCC00) across 86% of the width. Use very heavy condensed italic capitals, subtly rising to the right, with a crisp dark red block shadow offset down and right. Keep every letter completely visible.

Food scene
Shoot from a low three-quarter angle. In the lower half show two margherita pizzas on a dark rustic wooden table. A large foreground pizza on a round wooden board fills the width, with blistered golden crust, bright tomato sauce, bubbling mozzarella and fresh green basil. A silver server entering from the right lifts one triangular slice toward the right end of the headline. Stretch glossy strands of cheese down to the matching gap in the foreground pizza. Keep the second pizza smaller, slightly out of focus and partly cropped at the left edge behind it. Light from the upper left with warm highlights and rich contact shadows. Scatter a few crumbs and basil leaves near the bottom corners.

Finish
Center a bright yellow pill-shaped button at the bottom, 53% of the canvas width and 9% of the height, with 2% bottom margin. Set “ORDER NOW” in bold condensed italic dark red capitals. The only visible words are the Pizza Hut wordmark, BUY 1, GET 1 FREE and ORDER NOW. Print each once, exactly as spelled, without quotation marks. Exclude prices, captions, extra badges, borders, watermarks and mockup frames.
TEXT;
        } elseif ($poster) {
            $fields = [['key' => 'brand_logo', 'type' => 'image', 'label' => 'Your logo', 'required' => true]];
            $english = <<<'TEXT'
Edit the supplied poster reference into one finished 4:5 advertising image. Use {{brand_logo}} as the only brand logo. Replace the entire Pizza Hut mark inside the white rounded plaque at the top center. Fit the supplied logo within the plaque, preserving its exact proportions, lettering, colors and transparency. Remove all traces of the previous brand.

Keep every other detail of the reference unchanged. Preserve the deep red halftone sunburst, cream “BUY 1” above golden yellow “GET 1 FREE” in oversized slanted type with red shadows, two margherita pizzas, the lifted cheese-pull slice on the right, and the yellow “ORDER NOW” button. Keep all text spelled exactly as shown. No extra text, prices, watermarks or logos. Never print filenames or URLs. If an image cannot be opened, request that file before editing. Return only the finished poster.
TEXT;
        }
        DB::transaction(function () use ($prompts, $actor, $category, $fields, $english, $gujarati, $images, $poster, $slug, $master) {
            $prompt = $prompts->create([
                'title' => $master ? 'Pizza Hut — Cheese Pull Poster' : ($poster ? 'Pizza Hut — Buy 1 Get 1 Free' : 'Pizza Offer'), 'slug' => $slug, 'category_id' => $category->id,
                'description' => $master ? 'Create a Buy 1 Get 1 Free pizza poster with a golden cheese pull and bold red graphics.' : ($poster ? 'Upload your logo to replace the sample logo on this finished pizza poster.' : 'Build a pizza offer with your own photos, logo and exact offer text in English or Gujarati.'),
                'aspect_ratio' => '4:5', 'style' => 'Food photography', 'prompt_type' => $master ? 'standard' : 'customizable',
                'allow_customization' => ! $master, 'template_content' => $english, 'customization_schema' => $master ? null : ['fields' => $fields],
            ], $actor);
            Gate::forUser($actor)->authorize('publish', $prompt);
            Gate::forUser($actor)->authorize('manageImages', $prompt);
            if (! $poster) {
                $prompt->draftVersion->update(['settings' => ['translations' => ['Gujarati' => $gujarati], 'translation_source' => $english]]);
            }
            $asset = $poster ? 'pizza-hut-offer' : 'pizza-offer';
            $image = $images->store($prompt, new UploadedFile(base_path("../web/public/images/$asset.png"), "$slug.png", null, null, true), $poster ? 'Pizza Hut buy one get one free poster' : 'Margherita pizza with fresh basil', true, $actor);
            DB::afterRollBack(fn () => $images->discardCreatedFiles([[$image->disk, $image->path], [$image->thumbnail_disk, $image->thumbnail_path], [$image->original_disk, $image->original_path]]));
            $prompts->publish($prompt, null, $actor);
        });
        $cache->flush();
        $this->info('Installed Pizza Offer.');

        return self::SUCCESS;
    }
}
