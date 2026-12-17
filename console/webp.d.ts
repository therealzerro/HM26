/** The console build inlines its one picture (its page loads nothing from outside). */
declare module '*.webp' { const data: string; export default data; }
