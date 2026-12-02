import AccountsLayout from '../../components/AccountsLayout'
import ProjectsBoard from '../../components/projects/ProjectsBoard'

// Accounts has no Tasks screen, so a project's task link leads back here.
export default function AccountsProjects() {
  return (
    <AccountsLayout>
      <ProjectsBoard tasksPath="/accounts/projects" />
    </AccountsLayout>
  )
}