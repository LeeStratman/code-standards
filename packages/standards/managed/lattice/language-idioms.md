---
language: typescript
version: '5.9'
---

# Language Idioms: TypeScript

Strict mode everywhere, with `noUncheckedIndexedAccess` on (both come from `@leestratman/tsconfig`): treat every index access as possibly `undefined`.

## Error Handling

- Unchecked exceptions: `throw` instances of `Error` subclasses that set `this.name`; signatures never declare what they throw.
- A `catch` binding is `unknown`; narrow with `instanceof` (or by `error.name` across package boundaries that must not import the class) before reading it.
- When rethrowing with added context, use `new Error(message, { cause })` rather than concatenating messages.
- Async errors are rejected promises: always `await` or `return` a promise, never leave one floating. `Promise.all` fails fast; use `Promise.allSettled` only when partial failure is acceptable.
- Expected, non-exceptional failures (parsing, input validation) return a discriminated union `{ ok: true; … } | { ok: false; error }` instead of throwing. No Result library.
- Never swallow an error: an empty `catch` is a lint error.

## Type System & Object Model

- Structural typing: any value with the right shape satisfies an interface; no `implements` is required for compatibility.
- `interface` for object shapes (props, DTOs, rows, service deps); `type` aliases for unions, intersections, mapped and utility types.
- No `enum`: use string-literal unions, with `as const` objects/arrays when runtime values are needed. Use `satisfies` to check a literal against a type without widening it.
- Discriminated unions (a literal `kind`/`status`/`ok` field) model state and variants; narrow with `switch`/`if` on the discriminant and let exhaustiveness checks catch missing cases.
- Classes for services, repositories, connectors and errors; inheritance only for framework-style bases such as `Error`. Otherwise compose.
- Absence is `null` for stored/domain values (mirrors nullable DB columns) and `undefined` for optional properties and parameters (`?`).
- `unknown` over `any` (`any` is a lint error); `readonly` on fields and arrays that must not be mutated.

## Naming Conventions

- `camelCase` for variables, functions, methods and properties; `PascalCase` for types, interfaces, classes and React components; `SCREAMING_SNAKE_CASE` for module-level constants.
- No `I` prefix on interfaces.
- Acronyms are word-cased inside identifiers (`ApiException`, `getUserId`, `fetchUrl`), except where an external API dictates otherwise.
- Privacy uses the `private` keyword (not `#field`, not a leading underscore); a leading `_` means "intentionally unused".
- Hooks are `useX`; type-only symbols are imported with `import type`.

## Testing Patterns

- Vitest with `describe` / `it` blocks (not `test`), `expect(...)` matchers, and `it.each` for table-driven cases.
- Test files sit next to their source as `*.test.ts(x)`; DB-backed tests are `*.integration.test.ts`.
- Test doubles: `vi.fn()` for function stubs, `vi.mock()` for module-level substitution, and plain object literals that satisfy an interface (structural typing makes hand-written fakes cheap).
- Time: pass a fixed `now` to functions that accept one; use `vi.useFakeTimers()` only when the code under test reads the clock itself.

## Parameter & Function Design

- No named arguments: a function with several inputs takes a single options object, destructured in the signature with defaults (`{ limit = 20, includeArchived = false }: Options`).
- Defaulted trailing parameters for injectable values (`now: number = Date.now()`).
- Multiple results are returned as an object (or a discriminated union), not a tuple, unless the tuple is a well-known idiom (`[value, setValue]`).
- Function overloads only when the return type genuinely depends on the arguments; otherwise use a union parameter or generics.
- `async` functions always return `Promise<T>`; give exported functions explicit return types.

## Dependency Management

- Manual constructor injection, no DI container: a service's constructor takes an optional `deps` object whose fields default to the real implementations. Tests pass fakes; production passes nothing.
- Collaborator types are interfaces or the concrete class type; structural typing lets a fake satisfy either.
- ES modules (`"type": "module"`). Cross-package imports go through the package's `exports` entry points, never deep `src/**` paths. Import cycles are a lint error.
- In Next.js, server-only modules start with `import 'server-only'`, so client bundles never pull in Node-only code.

## Async & Concurrency

- Single-threaded event loop: concurrency means overlapping I/O. Run independent awaits together with `Promise.all`; await sequentially only when one call needs the previous result.
- Never `await` inside a loop over independent items; map to promises and `Promise.all` them (batch when the fan-out is large or rate-limited).
- React Server Components may be `async`; client components may not -- client data loading goes through TanStack Query hooks.
