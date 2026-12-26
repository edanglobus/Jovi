# The links in customer emails, and of a job sent by link, need no login, so whoever reads a stored link
# could open it. Google's request log keeps every full URL: leave these out. The API logs each of these
# requests itself, with the token cut out. It lives here because it needs logging rights, which no CI
# identity has.

locals {
  # Where a public link starts. A new page with a token in its path goes here too
  # (scripts/link-logs.test.mjs checks).
  link_paths = ["e", "r", "j", "logo", "email/unsubscribe"]

  # From the start of the address, so that a /v1 route with "/logo/" in the middle stays in the log.
  link_url = "(?i)^https?://[^/]+/+(${join("|", local.link_paths)})/"

  # A caller can write any referer and any path, and must not hide a call (with its IP) that way. So
  # the referer counts only for the icon a browser asks for by itself, and a path with "/../" stays:
  # the server runs /e/../auth/password-logins as /auth/password-logins.
  # [.] and not \.: Google doesn't say how it reads a backslash here.
  link_tokens_filter = <<-EOT
    log_id("run.googleapis.com/requests")
    (httpRequest.requestUrl=~"${local.link_url}"
     OR (httpRequest.referer=~"${local.link_url}" AND httpRequest.requestUrl=~"(?i)^https?://[^/]+/favicon[.]ico([?]|$)"))
    NOT httpRequest.requestUrl=~"(?i)^[^?]*/([.]|%2e){1,2}([/?]|$)"
  EOT
}

resource "google_logging_project_exclusion" "link_tokens" {
  for_each = var.environments

  project     = each.value.project_id
  name        = "link-tokens"
  description = "Requests with the token of a customer's link in the URL or the referer"
  filter      = local.link_tokens_filter

  depends_on = [google_project_service.env]
}
