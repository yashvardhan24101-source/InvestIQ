// Keep the fee table and the user's records connected to the dashboard data.
function lowerDashboard(){
 const lessons=concepts.map(([name,definition,,,example],i)=>`
  <details>
   <summary><span aria-hidden="true">[ ${i+1} ]</span>${esc(name)}<i aria-hidden="true"></i></summary>
   <p>${esc(definition)} ${esc(example)}</p>
  </details>`).join('')
 return `${dashboardFees()}
 <section class="full home-anchor" id="quick-lessons" tabindex="-1">
  <div class="iq-learn-title">
   <h2>Quick lessons</h2>
   <p>Open a concept for a short explanation and an example.</p>
   <a href="#learn">Take a quiz ${icon('arrow')}</a>
  </div>
  <div class="lesson-grid">${lessons}</div>
 </section>
 <footer class="full iq-close">
  <div class="iq-activity">
   <section>
    <h2>Needs your attention</h2>
    ${attention()}
    <div class="choices">${link('resolve','Find a missing SIP')}${link('claim','Check an offer')}</div>
   </section>
   <section><h2>Recent activity</h2>${recent()}</section>
  </div>
  <div class="dashboard-end">
   <span class="iq-end-logo"><b aria-hidden="true">↗</b>investiq</span>
   <button data-jump="content">Back to top <span aria-hidden="true">↑</span></button>
  </div>
 </footer>`
}
