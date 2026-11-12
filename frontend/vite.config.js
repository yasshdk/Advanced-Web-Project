import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "/", // support subdomains
  server: {
    host: true, // Allows Docker to expose the port to your PC
    port: 3000,
  },
});
