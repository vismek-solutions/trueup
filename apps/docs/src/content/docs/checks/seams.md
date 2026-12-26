---
title: Seams
description: Domain knowledge that leaks into reusable code with no import to show it.
claims:
  - generic-code-names-no-domain-concept
---

Some of your code is meant to be reused anywhere. Other code knows your business. The line between the two is a seam.

A [boundary](/concepts/boundaries/) catches a bad import across a seam. Domain knowledge has another way across, and that one leaves no import behind.

Here the domain owns a set of order states:

```ts
// src/domain/order.ts
export type OrderStatus = "awaiting_payment" | "shipped" | "refunded";
```

And a component decides what an unpaid order looks like, importing nothing:

```tsx
// src/components/StatusBadge.tsx
export const StatusBadge = ({ status }: { status: string }): string =>
  status === "awaiting_payment" ? "amber" : "grey";
```

Nothing links these two files, so a boundary has nothing to object to. The day awaiting_payment is renamed, the badge still compiles and it is wrong.

A seam rule is what catches it. Name the [zone](/concepts/zones/) that is meant to be generic, and the zones whose words it may not borrow:

```ts
seams: [{ generic: "components", domain: ["domain"] }]
```

Now the run says so:

```
generic-code-names-no-domain-concept        1 error
    src/components/StatusBadge.tsx:2:14  is components and names the value "awaiting_payment", which domain owns
```

You never list the words yourself. A domain zone owns the names its files export and the string values its sources contain.

## Fixing one

Let the domain side of the call pass in what the generic side needs. Here the badge takes a tone, warning or neutral, and the caller decides which one an unpaid order gets. The component then knows about badges, and the domain keeps its states.

Please do not add the word to the allow list to make the finding go away. The two files stay exactly as coupled as they were. That list is for words the two sides genuinely share.

A short string can also match by accident. The minLiteralLength setting is the length from which a string counts, and it is four unless you set it.

```ts
seams: [{ generic: "components", domain: ["domain"], allow: ["status"], minLiteralLength: 5 }]
```

## When to turn it on

Turn it on when you have a layer meant to be reusable: an engine, a renderer or a design system. The other half is a domain that layer is meant not to know about. If every zone in your project is domain code, there is no seam to guard.

### Where the vocabulary comes from

The words are worked out from your sources on every run. A new type is covered from the moment it exists, and a deleted one stops being covered.

To see the words one file may not use, [ask about that file](/concepts/zones/):

```sh
npx trueup explain src/components/StatusBadge.tsx
```
