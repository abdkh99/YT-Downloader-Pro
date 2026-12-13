# Create the GitHub repository once

The GitHub connection available to this workspace can inspect repositories and upload/update files, but it does not expose the GitHub API action for creating a brand-new repository.

Create the empty repository manually:

1. Open https://github.com/new while signed into the connected GitHub account (`abdkh99`).
2. Repository name: `YT-Downloader-Pro`.
3. Select **Public**.
4. Leave **Add a README**, **Add .gitignore**, and **Choose a license** unchecked.
5. Click **Create repository**.
6. Return to the chat and say: `تم إنشاء المستودع`.

After that, the connected GitHub tools can upload the project files and workflow. The workflow can then build a test artifact, and its first stable release can be published from **Actions → Build and publish Windows Portable → Run workflow** by enabling **Publish a stable GitHub Release from this commit**.
