<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up()
    {
        if (! Schema::hasColumn('ingredients', 'category')) {
            Schema::table('ingredients', function (Blueprint $table) {
                $table->string('category')->nullable()->after('name');
            });
        }
    }

    public function down()
    {
        if (Schema::hasColumn('ingredients', 'category')) {
            Schema::table('ingredients', function (Blueprint $table) {
                $table->dropColumn('category');
            });
        }
    }
};
