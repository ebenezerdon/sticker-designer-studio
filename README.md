Sticker Designer Studio

A joyful, production-quality browser app for creating custom stickers with shapes, text, images, and high-resolution PNG export. Built by [Teda.dev](https://teda.dev), the simplest AI app builder for regular people.

Features
- Creative landing page and focused design workspace
- Shapes: rectangle, circle, star, heart
- Text with font, size, bold, italic, and alignment controls
- Image uploads with automatic sizing
- Drag, resize, rotate via slider, opacity, fill, stroke, stroke width
- Layers: bring forward, send backward, duplicate, delete
- Templates to jumpstart designs
- Grid, snap to increments, zoom control
- High-resolution PNG export with optional background
- Local auto-save to restore progress
- Keyboard shortcuts: undo, redo, delete, arrow nudge

Tech stack
- HTML5 Canvas + jQuery 3.7.x for interactions
- Tailwind CSS via Play CDN for rapid, responsive styling
- Modular JavaScript under a single App namespace

Project structure
- index.html: Editorial landing page with CTA to the app
- app.html: Main designer interface
- styles/main.css: Custom CSS for polish and accessibility
- scripts/helpers.js: Utilities, local storage, history
- scripts/ui.js: Rendering, tools, events, templates, export
- scripts/main.js: Safe initialization orchestrator

Usage
1) Open index.html to explore and click Start designing, or open app.html directly.
2) Use the Tools panel to add shapes, text, or images.
3) Adjust properties in the Properties panel.
4) Reorder, duplicate, or delete objects from the top toolbar.
5) Export PNG when ready.

Data persistence
Your project is automatically saved to localStorage and can be restored with the Open button. No account required.

Accessibility
- Keyboard navigable controls with clear focus states
- WCAG-friendly contrast and reduced motion support

Notes
- Export uses a 2x scale for crisp results.
- Rotation is available via the Properties panel slider for precision.

License
This project is provided as-is for personal and educational use.
