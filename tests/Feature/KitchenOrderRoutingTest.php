<?php

namespace Tests\Feature;

use App\Http\Controllers\Admin\KitchenOrderController;
use App\Models\Item;
use App\Models\SaleItem;
use ReflectionClass;
use Tests\TestCase;

class KitchenOrderRoutingTest extends TestCase
{
    public function test_menu_visibility_both_is_classified_as_both_for_kitchen_views(): void
    {
        $controller = new KitchenOrderController();
        $saleItem = new SaleItem();
        $saleItem->setRelation('item', new Item(['menu_visibility' => 'both']));

        $reflection = new ReflectionClass($controller);
        $method = $reflection->getMethod('getKitchenType');
        $method->setAccessible(true);

        $this->assertSame('both', $method->invoke($controller, $saleItem));
    }
}
