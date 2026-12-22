# kmeans-steps

K-means is easy to run and hard to picture; this shows each assign and update step on a canvas.

![kmeans-steps](docs/screenshot.jpg)

## Run it
```
open index.html   # or double-click it, no build step, works offline
```

Click to add points, drag centroids, or pick Blobs, Moons or Uniform. Moons shows k-means failing: it cuts them with a straight border.
Checked by hand in headless Chromium (step, run to convergence, drag, k and init changes, 380px width). No automated tests.
Empty clusters keep their old centroid position, and convergence means one assign step changed nothing.

Live: https://sammy1-com.github.io/kmeans-steps/
