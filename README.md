# model-tests

A place to put things AI models build, one self-contained folder per test, so each can be run and deployed on its own.

| Folder | What it is | Stack |
| --- | --- | --- |
| [`mythos-game-1/`](mythos-game-1/) | **ECHO PROTOCOL**, a procedurally generated first-person sci-fi shooter for the browser | Three.js, no build step, zero-dependency Node server |

![ECHO PROTOCOL](mythos-game-1/docs/menu.jpg)

## Deploying a folder

Every folder ships its own `Dockerfile` and listens on port 3000, so on Dokploy (or any platform that builds from a subfolder):

1. Create an Application from this repo.
2. Set **Build Path** to the folder, for example `/mythos-game-1`.
3. Set **Build Type** to `Dockerfile`.
4. Add a domain pointing at container port **3000**.

Each folder's own README has the details and how to run it locally.

## Adding a test

Add a new folder next to the others with its own README and `Dockerfile` that serves on port 3000, then add a row to the table above.
