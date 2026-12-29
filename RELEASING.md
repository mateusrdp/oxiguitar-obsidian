# Releasing

1. In [oxiguitar-packages](https://github.com/mateusrdp/oxiguitar-packages/actions/workflows/release.yml), **Actions > Release > Run workflow**, from `develop`: repository `oxiguitar-obsidian`, and the version (in full for the first one: `1.0.0`). It changes the version, merges `develop` into `main` and tags it `v1.0.0`.
2. When [this repository's Release workflow](https://github.com/mateusrdp/oxiguitar-obsidian/actions/workflows/release.yml) is green, publish the draft on the [releases page](https://github.com/mateusrdp/oxiguitar-obsidian/releases), with "pre-release" unticked.

The draft is for the tag `1.0.0`, without the `v`, because Obsidian looks for a release with exactly the version in `manifest.json`. GitHub makes that tag when you publish. Both tags are on the same commit.

People who installed the plugin from Obsidian get the new version from there. Nothing has to be submitted again.

## The first time only: Obsidian's directory

Do this after the first release is published.

1. Sign in at [community.obsidian.md](https://community.obsidian.md) with an Obsidian account.
2. Under **GitHub**, select **Connect**.
3. Add a plugin, and give it `https://github.com/mateusrdp/oxiguitar-obsidian`.
4. Read the review. Errors stop people from installing the plugin; warnings don't. **Review branch** in the **...** menu checks a branch without a release.
5. Select **Publish**.

A fix for something the review found is a new release with a higher version.

Obsidian builds the plugin with `npm run build` to compare it with the release. It has no Rust, so the compiled renderer is committed, in `pkg/`; CI checks that it is what `crates/` builds.
