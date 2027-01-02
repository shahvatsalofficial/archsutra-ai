# Owner-only repository settings

These have no script or API path. Each is `NOT_RUN` until the owner does it; nothing waits for them.

## Social preview image

1. Open the repository on GitHub, then **Settings**, then **General**.
2. Under **Social preview**, choose **Edit**, then **Upload an image**.
3. Pick `docs/brand/png/github-social-preview-1280x640.png`.

## About text, homepage and topics

Run once with a token that can administer the repository:

```sh
npm run apply-repo-metadata
```

The weekly **Repository metadata** workflow reports whether the live values still match.
