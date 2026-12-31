---
title: Sibling directories
description: One rule keeps a row of look-alike directories from reaching into each other.
claims:
  - no-sibling-directory-reaches-another
  - no-file-sits-loose-beside-a-group#files-that-sit-beside-the-group
---

Picture a directory for each route in your app: src/routes/catalog, src/routes/checkout, src/routes/account. None of them should know about any other.

One rule says that for the whole row, and a route added tomorrow is covered as soon as its directory exists.

## Declaring a group

```yaml
# trueup.yaml
format: 1
zones:
  - name: routes
    patterns: [src/routes/**]
isolate:
  - siblings: src/routes/*
    except: [_shared]
```

The star stands for each directory in the row. Files in one of these directories may import each other, and may not reach into a sibling. Everything outside the group stays open to them, as far as your [boundaries](/concepts/boundaries/) allow.

The except list names the directory the group shares, and code that several routes need goes there. It holds directory names rather than paths, so _shared means src/routes/_shared.

### Groups inside a group

A pattern may hold more than one star. The pattern `apps/*/src/routes/*` keeps each route apart from every other one, in its own app and in the other apps.

A second rule one level down keeps the parts inside each route apart. Its pattern leaves out the shared directory, or the folders in there would be kept apart too:

```yaml
isolate:
  - siblings: src/routes/*
    except: [_shared]
  - siblings: src/routes/!(_*)/*
    except: [_shared]
```

### An order among the shared directories

A group often shares more than one directory. Listed as names, the shared directories may also reach each other.

To set an order among them, write an entry with the keys shared and allow. The allow list names the shared directories it may reach, as patterns.

```yaml
isolate:
  - siblings: src/routes/*
    except:
      - _shared
      - shared: _state
        allow: []
```

Now _state reaches no other shared directory, and _shared, still a plain name, reaches all of them. The routes reach both as before.

```
no-sibling-directory-reaches-another        1 error
    src/routes/_state/store.ts:1:10  is _state, shared with no reach into what else is shared, and may not reach _shared: money from src/routes/_shared/money.ts
```

Move the code into the directory it reached, or into one that may reach both. Please do not add that directory to the allow list. The finding goes away, and so does the order you wrote.

When a directory matches more than one entry, the first one wins. Put an entry with an allow list before a wide pattern, or the pattern quietly gives the directory its full reach.

### Leaving one name out of a list

Say every directory with an underscore in front is shared, and only _private is not. Put an exclamation mark in front of the part that must not follow, in round brackets:

```yaml
isolate:
  - siblings: src/routes/*
    except: [_!(private)]
```

The allow list and the wiring list take the same form.

## What it reports

```
no-sibling-directory-reaches-another        2 errors
    src/routes/account/orders/history.ts:1:10  is account and may not reach sibling catalog: price from src/routes/catalog/price.ts
    src/routes/checkout/page.ts:1:10  is checkout and may not reach sibling catalog: price from src/routes/catalog/price.ts
```

Depth does not matter. A file at src/routes/account/orders/history.ts still counts as account.

### Files that sit beside the group

A file directly in src/routes belongs to no part of the group and may import every route. That is right for the index file, whose job is to hold the group together. It is not what you want for a helper that ended up there because nobody decided where it went.

The wiring list says which files may sit there, and writing it down turns this question on. An empty list allows none.

```yaml
isolate:
  - siblings: src/routes/*
    except: [_shared]
    wiring: ["**/index.ts"]
```

```
no-file-sits-loose-beside-a-group           2 errors
    src/routes/formatMoney.ts  sits beside the siblings `src/routes/*` rather than in one of them
    src/routes/orderStatus.ts  sits beside the siblings `src/routes/*` rather than in one of them
```

Move each one into the route that uses it. If several routes use it, move it out of the parent entirely. The wiring list is for a file that assembles the group, not for one that has no home yet.

## Fixing one

When a run says one route reached into another, move the code they share into the shared directory and import it from there.

Please do not add the reached route to the except list. The finding goes away and the two routes stay tangled. That list is for a directory the whole group is meant to share.

To see what a file may reach before you write the import, [ask about the file](/concepts/zones/#asking-where-a-file-belongs). The answer names the group it belongs to and the shared directories it may use.
