import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // The Express app runs as a Neon Function on this branch.
  functions: {
    ebny: {
      name: "ابني شركة",
      source: "./dist/fn",
      bundler: "none",
      env: {
        JWT_SECRET: { value: process.env.JWT_SECRET, required: true },
        NODE_ENV: "production",
      },
    },
  },
  // Declare your Neon services here
  auth: false,
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire
      // Run `neon checkout <name>` to create a new branch with these settings
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  },
});
