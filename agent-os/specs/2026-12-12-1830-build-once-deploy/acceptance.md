# Acceptance: Build once, promote

Each line is one test in `scripts/deploy-plan.test.mjs` with the same words.

## Which environments a run deploys

- [x] Given a push to develop, when the run is planned, then only dev deploys and a build is allowed
- [x] Given a push to main, when the run is planned, then staging deploys, then prod
- [x] Given a push to main, when planned, then a build is allowed only for code develop never built (a hotfix)
- [x] Given a push to any other branch, when the run is planned, then nothing deploys
- [x] Given a manual run on main for prod with an older version, when planned, then only prod deploys and nothing is built
- [x] Given a manual run on develop that asks for prod, when planned, then it fails
- [x] Given a manual run with a version that is not a commit sha, when planned, then it fails
- [x] Given a rollback on main to a commit that is only on develop, when planned, then it fails

## One image per code

- [x] Given a commit on develop merged into main with a merge commit, when tags are made, then both get the same image tag
- [x] Given two commits with different code, when tags are made, then the image tags differ

## The workflow never rebuilds per environment

- [x] Given the deploy workflows, when read, then docker build and push appear only in the image job
- [x] Given the deploy workflows, when read, then every environment deploys the image digest from the image job
- [x] Given the deploy workflows, when read, then prod runs only after staging and calls the prod environment
- [x] Given the deploy workflows, when read, then the image job builds only when the image is missing and building is allowed
- [x] Given the docker build context, when read, then cloud credentials are kept out of it

## Out of scope

- A live deploy (nothing is applied yet); checked once Terraform and GitHub settings exist
