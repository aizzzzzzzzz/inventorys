<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::table('ingredients', function (Blueprint $table) {
            $table->decimal('current_stock', 10, 3)->default(0)->change();
            $table->decimal('min_stock', 10, 3)->default(0)->change();
            $table->decimal('quantity', 10, 3)->default(0)->change();
        });
    }

    public function down()
    {
        Schema::table('ingredients', function (Blueprint $table) {
            $table->integer('current_stock')->default(0)->change();
            $table->integer('min_stock')->default(0)->change();
            $table->integer('quantity')->default(0)->change();
        });
    }
};