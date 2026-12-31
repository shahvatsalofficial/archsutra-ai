# Does the audit run offline?

<!-- summary: Yes. The default audit reads the files on disk and makes no network call. The intel-sync command is the exception: it downloads a public adv -->

Yes. The default audit reads the files on disk and makes no network call. The intel-sync command is the exception: it downloads a public advisory feed, and it runs when you ask for it. The explain command can talk to a local model. The serve command listens locally. The offline flag refuses those three commands.

Updated 2027-01-01.

## Numbers

| Measure | Value | Labeled findings |
|---|---|---|
| Precision, later batch | 95% | 21 |
| Worth acting on | 52% | 21 |

## Sources

- [Security and privacy](../handbook/07-security-privacy-legal.md)
