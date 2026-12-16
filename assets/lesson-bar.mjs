const policy = document.querySelector('[data-submission-policy="weekly"]')
if (policy) {
  const details = document.createElement('details')
  details.className = 'course-deadline'
  const heading = document.createElement('summary')
  heading.textContent = 'Dorëzo edhe gjatë javës · Afati dhe udhëzimet'
  policy.replaceWith(details)
  details.append(heading, policy)
}
