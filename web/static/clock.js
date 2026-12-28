// Calls `f` once a second, also in a tab that has been hidden for long. The page's own timers then run only
// once a minute. Those of a worker do not. Returns a function that stops it.
function everySecond(f) {
  const url = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0),1000);"],{type:"text/javascript"}));
  const worker = new Worker(url);
  worker.onmessage = () => f();
  return () => {
    worker.terminate();
    URL.revokeObjectURL(url);
  };
}
