# Security

## Report a problem

Please do not write about it in public first. Use one of these:

- [Report it privately on GitHub](https://github.com/useLangrad/langrad-app/security/advisories/new)
- Write to security@langrad.com

Say which version and system you use, what happens, and how to repeat it. A small example helps most. Never send real passwords, wallet keys or chats of other people.

We are a small team. We try to answer within 5 days, tell you what we found, and name you in the release notes if you wish. We do not pay rewards at the moment.

## Which versions get fixes

Only the [newest release](https://github.com/useLangrad/langrad-app/releases/latest).

## What we want to hear about

- Something that leaves the closed copy in which code is repaired
- An action that happens without the approval it needs
- A way to read chats, corrections, keys or backups that should be closed
- A visitor of a shared worker who reaches more than its answers
- A web page or another program that gets into the local window or API without a key
- A download that is accepted although it was changed
- Anything on langrad.com that shows one visitor's data to another

A wrong or rude answer of a model is not a security problem, unless it leads to one of the above.

## Rules for testing

Test on your own computer and with your own data. Do not overload langrad.com, and do not use the workers of other people. If you keep to this and act in good faith, we will not take legal action against you.

## Known limits

- The installers are not signed with an Apple or Windows certificate yet. Compare the file with `SHA256SUMS` in the release.
- The key that opens saved chats lies beside them on your computer. It protects a copy of the chats alone, not a computer that somebody else controls.
- Corrections are not encrypted yet.
- Outside experts have not checked the encryption, the backup or the contracts.
