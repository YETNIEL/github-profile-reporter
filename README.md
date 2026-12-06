# GitHub Profile Reporter

## About the Project

GitHub Profile Reporter is a console application that helps a small coding school learn about its students' public GitHub work, without opening each profile and repository page by hand.

It fetches live public data for two developers and prints a short, readable report for each one: who they are, how many followers and public repositories they have, and their recently updated public repositories with languages and star counts.

It uses two public GitHub REST API endpoints:

- Get a user's profile — `GET https://api.github.com/users/USERNAME`
- Get a user's recently updated repositories — `GET https://api.github.com/users/USERNAME/repos?per_page=10&sort=updated`

No authentication token is needed. Unauthenticated requests are limited to 60 per hour per IP address, so the program makes only the requests it needs (two per developer) and never retries a rate-limited request in a loop.

## Features

- Reports on two public GitHub users.
- Lists recently updated public repositories.
- Summarizes repository star counts.
- Handles missing users, rate limits, and network errors.
- Shows unique languages and the top 3 shown repositories by stars, with a link to each repository.
- Accepts the two usernames as command-line arguments.

## Technologies Used

- JavaScript
- Node.js 22 or later
- GitHub REST API
- Node.js built-in `fetch()` — no Express, no Axios, no database, no external packages

## Week 2 Concepts Demonstrated

- **Promises** — `fetch()` returns a promise for the HTTP response, and `response.json()` returns another promise for the parsed body. In `getReport()`, `Promise.all()` returns a promise that fulfills with both responses.
- **async/await** — `getReport()` is declared `async`, and `main()` is an `async` function. `await` pauses that function until a promise settles, without blocking the rest of the program.
- **Promise.all()** — the profile and repository requests are independent, so they are started together with `Promise.all([fetch(profileUrl), fetch(reposUrl)])` inside `getReport()`.
- **try/catch/finally** — the calling code in `main()` wraps each report attempt in `try/catch/finally`: `try` runs the report, `catch` prints the right message for each failure, and `finally` always prints `Report attempt finished.`
- **throw** — `getReport()` throws a `GitHubUserNotFoundError` on a 404, and throws an `Error` with the rate-limit message on a 403/429 with `x-ratelimit-remaining: 0`.
- **A custom error class** — `GitHubUserNotFoundError extends Error` carries the missing username in `this.username`, so the caller can handle a missing user separately from other failures.
- **A class with two separate instances** — `GitHubReporter` has a constructor that stores the username as `this.username`, and `getReport()` and `formatReport(report)` methods. `new GitHubReporter("octocat")` and `new GitHubReporter("torvalds")` are two separate instances; each keeps its own username and report.

### Asynchronous execution

The program can print `Fetching GitHub profiles...` before any `fetch()` result arrives because `fetch()` is asynchronous: it starts the network request and returns a promise immediately, and the program keeps running. Waiting for a network response does not require a blocking loop — `await` pauses only the `async` function that is waiting, while Node.js can do other work, and the function resumes when the promise settles.

### Callbacks and promises

The program uses a callback with an array method: the callback passed to `map()` in `getReport()` runs once per repository to transform it, and the callbacks passed to `forEach()` in `formatReport()` run once per repository to build a line of text. Those are **synchronous callbacks** — they run immediately, in order, while `map()` / `forEach()` is running.

An **asynchronous callback** is different: it runs later, when something finishes — for example, the function passed to `.then()` runs only after a promise fulfills. A synchronous callback is called by the array method right now; an asynchronous callback is called by the promise machinery later.

In the request flow:

- **Pending** — a `fetch()` promise while the request is still in flight.
- **Fulfilled** — a `fetch()` promise once GitHub has returned a response (even a 404 — the response arrived, so the promise fulfilled; that is why `response.ok` must still be checked).
- **Rejected** — a `fetch()` promise when the request could not complete at all, for example when there is no internet connection.

### Promise chains — alternative example

The real program uses `async/await`. The same `getReport()` call could also be consumed with a promise chain, without an extra API call:

```js
const reporter = new GitHubReporter("octocat");

reporter
  .getReport()
  .then((report) => {
    console.log(reporter.formatReport(report));
  })
  .catch((error) => {
    if (error instanceof GitHubUserNotFoundError) {
      console.log(`GitHub user not found: ${error.username}`);
    } else {
      console.log(error.message);
    }
  })
  .finally(() => {
    console.log("Report attempt finished.");
  });
```

`.then()` runs if the promise fulfills, `.catch()` runs if it rejects, and `.finally()` runs either way.

### async/await and parallel operations

`getReport()` is `async` and uses `Promise.all()` for the profile and repository requests because the two requests are independent — neither needs the other's result.

The result order of `Promise.all()` remains stable even when the requests finish at different times because `Promise.all()` returns the results in the same order as the promises were given, not in the order they finished. `results[0]` is always the profile response and `results[1]` is always the repositories response.

### Error handling

The program demonstrates `try`, `catch`, `finally`, `throw`, `response.ok`, and the custom error class `GitHubUserNotFoundError`.

The three failures are different:

- **404 (missing user)** — the request completed, but GitHub has no such user. `fetch()` fulfills, `response.ok` is `false`, and the program throws `GitHubUserNotFoundError` and prints `GitHub user not found: <username>`.
- **Rate limit (403 or 429, `x-ratelimit-remaining: 0`)** — the request completed, but GitHub is temporarily refusing requests because the 60-per-hour unauthenticated limit was reached. The program prints `GitHub rate limit reached. Try again later.` and does not retry.
- **Network failure** — the request never completed, so `fetch()` rejects (a `TypeError`, for example `fetch failed`). There is no HTTP status at all. The program prints `Could not reach GitHub. Check your connection.` and never prints a raw stack trace.

### Class instance vs. ordinary object

A **class instance** is created with `new GitHubReporter("octocat")`. It has the class's methods (`getReport()`, `formatReport()`) and its own instance property `this.username`.

An **ordinary API response object** is just data returned by GitHub — for example, the object from `await profileResponse.json()`. It has properties like `login`, `name`, and `followers`, but it is not a `GitHubReporter` and has none of its methods. The report object built in `getReport()` is likewise an ordinary object, not a class instance.

## Questions

### 1. Why can the profile and repository requests run in parallel?

Because they are independent: neither request needs the result of the other. The profile URL and the repositories URL are both built from `this.username` alone, so both `fetch()` calls can start at the same time with `Promise.all()` instead of waiting for one to finish before starting the other.

### 2. Why do you await response.json() after awaiting fetch()?

Because `fetch()` and `response.json()` return two different promises. `await fetch()` gives the HTTP response (headers and status, with the body still unread). `response.json()` reads and parses that body, and returns another promise for the parsed JavaScript value — so it must be awaited too.

### 3. How does an HTTP 404 differ from a rejected fetch() request?

A 404 is a completed request with an unsuccessful response: `fetch()` fulfills with a response object whose `response.ok` is `false` and whose status is 404. A rejected `fetch()` means the request never completed at all — for example, no internet — so there is no response object and no status to check. The program checks `response.ok` for the first case and catches the rejection for the second.

### 4. What does this.username refer to for each reporter instance?

`this` refers to the instance the method was called on, so `this.username` is that instance's own username: `"octocat"` for `reporter1` and `"torvalds"` for `reporter2`. Each instance keeps its own value, so one reporter's data never changes the other's.

### 5. Which callbacks appear in your program, and when do they run?

- The callback passed to `map()` in `getReport()` — runs once per repository, immediately, while `map()` transforms the raw API repositories into report objects.
- The callbacks passed to `reduce()` — run once per repository, immediately, while adding up total stars and finding the most-starred repository.
- The callbacks passed to `forEach()` in `formatReport()` — run once per repository, immediately and in order, while building the formatted list of repositories and the top-3 list.
- The callbacks passed to `.then()`, `.catch()`, and `.finally()` in the README promise-chain example — these are asynchronous callbacks, and they run later, only when the `getReport()` promise fulfills, rejects, or settles.

## Extra Challenges Completed

1. **Command-line arguments** — `node main.js <username1> <username2>` uses the given usernames; with no arguments it defaults to `octocat` and `torvalds`.
2. **Programming languages** — each report lists all unique programming languages found in the shown repositories.
3. **Top three repositories** — each report lists the top 3 shown repositories by stars, clearly labelled as the top 3 among the returned (shown) repositories.
4. **Repository links** — each repository line is followed by its `html_url`, so the teacher can visit it directly.
5. **Sequential vs. parallel requests** — the two reporters run one after another (sequential, so the reports appear in order), while the profile and repository requests inside each reporter run in parallel with `Promise.all()`. A sequential version of the two requests inside `getReport()` would wait for the profile response before even starting the repositories request, so it would usually take longer in total; the parallel version starts both at once. No exact speed improvement is claimed, because network timing varies.

## How to Run

1. Install Node.js 22 or later and connect to the internet.
2. Clone or download this repository.
3. Run:

```bash
node main.js
```

4. To report on different GitHub users, run:

```bash
node main.js <username1> <username2>
```

For example: `node main.js octocat torvalds`

Or change the two default usernames in `main.js` — the line near the bottom that reads:

```js
const [username1 = "octocat", username2 = "torvalds"] = process.argv.slice(2);
```

Replace `"octocat"` and `"torvalds"` with any two public GitHub usernames. No token or API key is needed.

## Sample Output

Successful run (`node main.js`, 6 Dec 2026 — live GitHub data as of that day):

```text
Fetching GitHub profiles...
============================================
         GITHUB PROFILE REPORTER
============================================

Username: octocat
Name: The Octocat
Bio: No bio provided
Followers: 25546
Public repositories on GitHub: 8
Repositories shown: 8

RECENTLY UPDATED REPOSITORIES
-----------------------------
1. Spoon-Knife | HTML | 14263 stars
   https://github.com/octocat/Spoon-Knife
2. Hello-World | No language listed | 4096 stars
   https://github.com/octocat/Hello-World
3. linguist | Ruby | 788 stars
   https://github.com/octocat/linguist
4. octocat.github.io | CSS | 1223 stars
   https://github.com/octocat/octocat.github.io
5. git-consortium | No language listed | 639 stars
   https://github.com/octocat/git-consortium
6. boysenberry-repo-1 | No language listed | 497 stars
   https://github.com/octocat/boysenberry-repo-1
7. hello-worId | No language listed | 850 stars
   https://github.com/octocat/hello-worId
8. test-repo1 | No language listed | 514 stars
   https://github.com/octocat/test-repo1
-----------------------------
Total stars in shown repositories: 22870
Most starred shown repository: Spoon-Knife
Unique languages in shown repositories: HTML, Ruby, CSS

TOP 3 SHOWN REPOSITORIES BY STARS
-----------------------------
1. Spoon-Knife | 14263 stars
2. Hello-World | 4096 stars
3. octocat.github.io | 1223 stars

Report attempt finished.

============================================
         GITHUB PROFILE REPORTER
============================================

Username: torvalds
Name: Linus Torvalds
Bio: No bio provided
Followers: 334087
Public repositories on GitHub: 13
Repositories shown: 10

RECENTLY UPDATED REPOSITORIES
-----------------------------
1. linux | C | 257308 stars
   https://github.com/torvalds/linux
2. AudioNoise | C | 4540 stars
   https://github.com/torvalds/AudioNoise
3. uemacs | C | 2213 stars
   https://github.com/torvalds/uemacs
4. makera-pcb | No language listed | 64 stars
   https://github.com/torvalds/makera-pcb
5. GuitarPedal | C | 2539 stars
   https://github.com/torvalds/GuitarPedal
6. HunspellColorize | C | 405 stars
   https://github.com/torvalds/HunspellColorize
7. 1590A | OpenSCAD | 588 stars
   https://github.com/torvalds/1590A
8. pesconvert | C | 597 stars
   https://github.com/torvalds/pesconvert
9. test-tlb | C | 1096 stars
   https://github.com/torvalds/test-tlb
10. ScrollWheel | C | 389 stars
   https://github.com/torvalds/ScrollWheel
-----------------------------
Total stars in shown repositories: 269739
Most starred shown repository: linux
Unique languages in shown repositories: C, OpenSCAD

TOP 3 SHOWN REPOSITORIES BY STARS
-----------------------------
1. linux | 257308 stars
2. AudioNoise | 4540 stars
3. GuitarPedal | 2539 stars

Report attempt finished.
```

Missing-user run (`node main.js octocat made-up-user-123456`):

```text
Fetching GitHub profiles...

============================================
         GITHUB PROFILE REPORTER
============================================

Username: octocat
Name: The Octocat
Bio: No bio provided
Followers: 25546
Public repositories on GitHub: 8
Repositories shown: 8
[... same repository list as above ...]
Total stars in shown repositories: 22870
Most starred shown repository: Spoon-Knife
Unique languages in shown repositories: HTML, Ruby, CSS

TOP 3 SHOWN REPOSITORIES BY STARS
-----------------------------
1. Spoon-Knife | 14263 stars
2. Hello-World | 4096 stars
3. octocat.github.io | 1223 stars

Report attempt finished.

GitHub user not found: made-up-user-123456

Report attempt finished.
```

Note: profile names, repository names, follower counts, and star counts are live GitHub data and change over time — they are never hardcoded in the program.

## Author

Nebiyu Biniyam Solomon

## Project Context

BeXpert — Week 2 Asynchronous JavaScript Fundamentals
