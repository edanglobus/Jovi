# Acceptance: getting around the web

## Customers table and job panel

- [x] Given a customer or a job open beside the Customers table, then Jobs and Spent leave a narrow table; with none
      open every column shows
- [x] Given a job with Cancel job, then it is first in the footer, in red text; the next step is last
- [x] Given an accepted, on the way or arrived job the person may close, then Close the job is the main button
- [x] Given a job opened from a customer or a tech, then the panel says "Peter Lang / Job #1005", the name goes back, and the
      status line has no number
- [x] Given a job that may no longer be read, then the trail has no job number

## Breadcrumbs

- [x] Given an inner page, then its breadcrumb names the page above it as a link and itself as the current page
- [x] Given History opened from Money, then it says Money / History and the side menu stays on Money, also after another
      year is picked
- [x] Given History opened from Insights, then it says Insights / History and the menu is on Insights

## Calendar

- [x] Given today's Day, when it opens, then the current time is in view near the top, and earlier hours are a scroll up
- [x] Given another day, then it opens at its first hour
- [x] Given the Day is read again, then it does not move
- [x] Given a Day scrolled down, then the tech names stay in view
- [x] Given three techs at 1280 px, then all columns are in view (jobs that overlap make their column wider)

## After Assign

- [x] Given a job was given to a tech, then a message says "Lucy Hart sent to Chris" with Change
- [x] Given Change, then the list of techs opens on that job to move it
- [x] Given the assign failed, then no message says it was sent
- [x] Given the business or the person changes, then the message goes

## Out of scope

- The phone app; New job's own "who gets it"
