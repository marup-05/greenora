import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { CategoryModel } from "../models/category.model.js";

interface DefaultCategory {
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
}

const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  {
    name: "Fruits",
    slug: "fruits",
    description: "Fresh seasonal fruits and orchard picks.",
    imageUrl: "https://placehold.co/600x400/16a34a/ffffff?text=Fruits",
  },
  {
    name: "Vegetables",
    slug: "vegetables",
    description: "Farm-fresh vegetables and leafy greens.",
    imageUrl: "https://placehold.co/600x400/16a34a/ffffff?text=Vegetables",
  },
  {
    name: "Dairy & Eggs",
    slug: "dairy-eggs",
    description: "Milk, cheese, yogurt, butter and farm eggs.",
    imageUrl: "https://placehold.co/600x400/16a34a/ffffff?text=Dairy%20%26%20Eggs",
  },
  {
    name: "Meat & Fish",
    slug: "meat-fish",
    description: "Fresh cuts of meat, poultry and seafood.",
    imageUrl: "https://placehold.co/600x400/16a34a/ffffff?text=Meat%20%26%20Fish",
  },
  {
    name: "Rice & Grains",
    slug: "rice-grains",
    description: "Rice, lentils, flour and whole grains.",
    imageUrl: "https://placehold.co/600x400/16a34a/ffffff?text=Rice%20%26%20Grains",
  },
  {
    name: "Beverages",
    slug: "beverages",
    description: "Juices, tea, coffee and refreshing drinks.",
    imageUrl: "https://placehold.co/600x400/16a34a/ffffff?text=Beverages",
  },
  {
    name: "Snacks",
    slug: "snacks",
    description: "Chips, biscuits, nuts and everyday treats.",
    imageUrl: "https://placehold.co/600x400/16a34a/ffffff?text=Snacks",
  },
  {
    name: "Bakery",
    slug: "bakery",
    description: "Bread, buns, cakes and freshly baked goods.",
    imageUrl: "https://placehold.co/600x400/16a34a/ffffff?text=Bakery",
  },
  {
    name: "Frozen Foods",
    slug: "frozen-foods",
    description: "Frozen vegetables, meals and ice cream.",
    imageUrl: "https://placehold.co/600x400/16a34a/ffffff?text=Frozen%20Foods",
  },
  {
    name: "Cooking Essentials",
    slug: "cooking-essentials",
    description: "Oil, salt, spices, sauces and kitchen staples.",
    imageUrl: "https://placehold.co/600x400/16a34a/ffffff?text=Cooking%20Essentials",
  },
];

async function seedCategories(): Promise<void> {
  await connectDatabase();

  let created = 0;
  let skipped = 0;

  try {
    for (const category of DEFAULT_CATEGORIES) {
      const result = await CategoryModel.updateOne(
        {
          $or: [{ name: category.name }, { slug: category.slug }],
        },
        {
          $setOnInsert: {
            ...category,
            isActive: true,
          },
        },
        { upsert: true },
      );

      if (result.upsertedCount > 0) {
        created += 1;
        console.log(`[seed] Created category: ${category.name}`);
      } else {
        skipped += 1;
        console.log(`[seed] Already exists, skipped: ${category.name}`);
      }
    }

    console.log(
      `[seed] Default categories ready: ${created} created, ${skipped} existing, ${DEFAULT_CATEGORIES.length} total.`,
    );
  } finally {
    await disconnectDatabase();
  }
}

void seedCategories().catch(async (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[seed] Failed to seed default categories: ${message}`);
  await disconnectDatabase().catch(() => undefined);
  process.exitCode = 1;
});
