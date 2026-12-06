// ============================================================
// GitHub Profile Reporter
// BeXpert | Week 2 Project
// AI-Powered Backend Development
// Module: Asynchronous JavaScript and Object-Oriented Basics
// for Backend Development
// Console Application – run with: node main.js
// Optional: node main.js <username1> <username2>
// Author: Nebiyu Biniyam Solomon
// ============================================================
// What it does:
//   Fetches live public GitHub data for two developers and
//   prints a short, readable report for each one.
//   No Express, no database, no API key, no external packages.
//   Only Node.js 22+ built-in fetch() and the public GitHub API.
//
// Endpoints used:
//   GET https://api.github.com/users/USERNAME
//   GET https://api.github.com/users/USERNAME/repos?per_page=10&sort=updated
// ============================================================

// ------------------------------------------------------------
// Custom error class – Missing GitHub User (404)
// ------------------------------------------------------------
// A custom error lets the calling code tell a missing user
// apart from a rate limit or a network failure, and handle
// each one with its own message.
class GitHubUserNotFoundError extends Error {
  constructor(username) {
    super(`GitHub user not found: ${username}`);
    this.name = "GitHubUserNotFoundError";
    this.username = username;
  }
}

// ------------------------------------------------------------
// Class Design – GitHubReporter
// ------------------------------------------------------------
// One reporter object = one developer.
// `this.username` is an instance property: reporter1 keeps
// "octocat" and reporter2 keeps "torvalds" separately, so
// one reporter's data can never change the other's.
class GitHubReporter {
  constructor(username) {
    this.username = username;
  }

  // ----------------------------------------------------------
  // async getReport()
  // Fetches the profile and the repositories in parallel,
  // checks both responses, and builds and returns a report
  // object. It does NOT print anything itself.
  // ----------------------------------------------------------
  async getReport() {
    const profileUrl = `https://api.github.com/users/${this.username}`;
    const reposUrl = `https://api.github.com/users/${this.username}/repos?per_page=10&sort=updated`;

    // A valid User-Agent header is required by the GitHub API.
    const headers = { "User-Agent": "github-profile-reporter" };

    // Promise.all() starts both independent requests in
    // parallel. Neither request needs the other's result, so
    // there is no reason to wait for one before starting
    // the other. Promise.all() keeps the result order stable:
    // results[0] is always the profile, results[1] is always
    // the repositories, even if the repos response finishes
    // first. A pending promise is a request still in flight;
    // a fulfilled promise is a completed response; a rejected
    // promise here is a fetch() that could not complete
    // at all (for example, no internet).
    const [profileResponse, reposResponse] = await Promise.all([
      fetch(profileUrl, { headers }),
      fetch(reposUrl, { headers }),
    ]);

    // Rate limit: HTTP 403 or 429 with no requests left.
    // Do NOT retry in a loop.
    const profileRemaining = profileResponse.headers.get("x-ratelimit-remaining");
    const reposRemaining = reposResponse.headers.get("x-ratelimit-remaining");
    const isRateLimited =
      (profileResponse.status === 403 || profileResponse.status === 429 || reposResponse.status === 403 || reposResponse.status === 429) &&
      (profileRemaining === "0" || reposRemaining === "0");
    if (isRateLimited) {
      throw new Error("GitHub rate limit reached. Try again later.");
    }

    // Missing user: GitHub returns HTTP 404. fetch() does NOT
    // reject on a 404 — it returns a completed response with
    // response.ok === false — so we must check the status
    // ourselves and throw the custom error.
    if (profileResponse.status === 404 || reposResponse.status === 404) {
      throw new GitHubUserNotFoundError(this.username);
    }

    // response.ok is true only for a 2xx status. Check both
    // responses before using any of their data.
    if (!profileResponse.ok || !reposResponse.ok) {
      throw new Error(`GitHub request failed with status ${profileResponse.status}.`);
    }

    // await response.json() — fetch() gives a promise for the
    // HTTP response, response.json() gives another promise
    // for the parsed body. Both must be awaited.
    const profile = await profileResponse.json();
    const repos = await reposResponse.json();

    // --------------------------------------------------------
    // Repository Analysis
    // map() transforms each raw API repository into the
    // small object the report needs. The callback passed to
    // map() is a synchronous callback: it runs immediately,
    // once per repository, while map() is running — unlike
    // an asynchronous callback, which runs later when a
    // promise settles.
    // --------------------------------------------------------
    const repositories = repos.map((repo) => ({
      name: repo.name,
      language: repo.language || "No language listed",
      stars: repo.stargazers_count,
      url: repo.html_url,
    }));

    // reduce() adds up all the stars in the shown repos.
    const totalStars = repositories.reduce((sum, repo) => sum + repo.stars, 0);

    // Most-starred shown repository, or "None" if there are none.
    const mostStarredRepo = repositories.reduce(
      (max, repo) => (max === null || repo.stars > max.stars ? repo : max),
      null
    );

    // Extra Challenge 2: all unique languages in the shown repos.
    // "No language listed" is a fallback, not a language,
    // so it is left out of this list.
    const uniqueLanguages = [
      ...new Set(
        repositories
          .map((repo) => repo.language)
          .filter((language) => language !== "No language listed")
      ),
    ];

    // Extra Challenge 3: top three shown repos by stars.
    // [...repositories] copies the array first so sort()
    // does not reorder the original list.
    const topThree = [...repositories]
      .sort((a, b) => b.stars - a.stars)
      .slice(0, 3);

    // The report is an ordinary JavaScript object — NOT a
    // GitHubReporter instance. A class instance is created
    // with `new` and has the class's methods; an API response
    // object is just data returned by GitHub.
    return {
      username: profile.login,
      name: profile.name || profile.login,
      bio: profile.bio || "No bio provided",
      followers: profile.followers,
      publicRepos: profile.public_repos,
      repositoriesShown: repositories.length,
      repositories,
      totalStars,
      mostStarred: mostStarredRepo ? mostStarredRepo.name : "None",
      uniqueLanguages,
      topThree,
    };
  }

  // ----------------------------------------------------------
  // formatReport(report)
  // Converts a report object into readable console text and
  // RETURNS it. It does not print anything — the calling
  // code below prints the returned text.
  // ----------------------------------------------------------
  formatReport(report) {
    const lines = [];
    lines.push("============================================");
    lines.push("         GITHUB PROFILE REPORTER");
    lines.push("============================================");
    lines.push("");
    lines.push(`Username: ${report.username}`);
    lines.push(`Name: ${report.name}`);
    lines.push(`Bio: ${report.bio}`);
    lines.push(`Followers: ${report.followers}`);
    lines.push(`Public repositories on GitHub: ${report.publicRepos}`);
    lines.push(`Repositories shown: ${report.repositoriesShown}`);
    lines.push("");
    lines.push("RECENTLY UPDATED REPOSITORIES");
    lines.push("-----------------------------");

    if (report.repositories.length === 0) {
      lines.push("No public repositories found.");
    } else {
      // forEach() with a callback: the callback runs once
      // per repository, in order, while formatting the list.
      report.repositories.forEach((repo, index) => {
        lines.push(`${index + 1}. ${repo.name} | ${repo.language} | ${repo.stars} stars`);
        lines.push(`   ${repo.url}`);
      });
    }

    lines.push("-----------------------------");
    lines.push(`Total stars in shown repositories: ${report.totalStars}`);
    lines.push(`Most starred shown repository: ${report.mostStarred}`);
    lines.push(
      `Unique languages in shown repositories: ${
        report.uniqueLanguages.length > 0 ? report.uniqueLanguages.join(", ") : "None"
      }`
    );
    lines.push("");
    lines.push("TOP 3 SHOWN REPOSITORIES BY STARS");
    lines.push("-----------------------------");
    if (report.topThree.length === 0) {
      lines.push("None");
    } else {
      report.topThree.forEach((repo, index) => {
        lines.push(`${index + 1}. ${repo.name} | ${repo.stars} stars`);
      });
    }

    return lines.join("\n");
  }
}

// ------------------------------------------------------------
// Calling code – process the two reporters one after another
// ------------------------------------------------------------
// Extra Challenge 1: usernames can come from the command
// line, e.g. `node main.js octocat torvalds`.
// If no arguments are given, the defaults below are used.
const [username1 = "octocat", username2 = "torvalds"] = process.argv.slice(2);

const reporter1 = new GitHubReporter(username1);
const reporter2 = new GitHubReporter(username2);

async function main() {
  // This line prints BEFORE any fetch() result arrives.
  // That is possible because fetch() is asynchronous: it
  // starts the request and returns a promise immediately,
  // and the program keeps running instead of blocking in
  // a loop while it waits for the network.
  console.log("Fetching GitHub profiles...");

  // Sequential on the outside (reporter1, then reporter2,
  // so the reports appear in order), parallel on the inside
  // (profile + repos via Promise.all() in getReport()).
  for (const reporter of [reporter1, reporter2]) {
    try {
      const report = await reporter.getReport();
      console.log(reporter.formatReport(report));
    } catch (error) {
      // Missing user — handled separately by its custom class.
      if (error instanceof GitHubUserNotFoundError) {
        console.log(`GitHub user not found: ${error.username}`);
      } else if (
        error instanceof TypeError ||
        error.message.includes("fetch failed") ||
        error.message.includes("network")
      ) {
        // Network failure: fetch() rejected, so the request
        // never completed. No raw stack trace is printed.
        console.log("Could not reach GitHub. Check your connection.");
      } else {
        // Rate limit and any other HTTP failure: the message
        // itself is the useful message, e.g.
        // "GitHub rate limit reached. Try again later."
        console.log(error.message);
      }
    } finally {
      // Runs after every report attempt, success or failure.
      console.log("\nReport attempt finished.\n");
    }
  }
}

main();
