<script setup lang="ts">
import { AuthType, type CreateUserInput, TeamRole } from '@types'

const newUser = ref<CreateUserInput>({
  email: 'hrichard206@gmail.com',
  username: 'test',
  avatar: 'https://i.imgur.com/6VBx3io.png',
  authType: AuthType.GITHUB,
})
const loading = ref(false)

async function testNewUserMail() {
  loading.value = true
  try {
    await $fetch('/api/mail/welcome', {
      method: 'POST',
      body: {
        email: newUser.value.email,
        username: newUser.value.username,
      },
    })
    toast.success('Email sent')
  } catch (error) {
    toast.error('Failed to send email')
  }
  loading.value = false
}

const invitationTest = ref({
  email: 'hrichard206@gmail.com',
  teamName: 'Acme Corp',
  inviterName: 'Hugo',
  role: TeamRole.MEMBER,
})
const invitationLoading = ref(false)

async function testInvitationMail() {
  invitationLoading.value = true
  try {
    await $fetch('/api/mail/invitation', {
      method: 'POST',
      body: {
        email: invitationTest.value.email,
        teamName: invitationTest.value.teamName,
        inviterName: invitationTest.value.inviterName,
        role: invitationTest.value.role,
      },
    })
    toast.success('Invitation email sent')
  } catch (error) {
    toast.error('Failed to send invitation email')
  }
  invitationLoading.value = false
}

const otpTest = ref({
  email: 'hrichard206@gmail.com',
  otp: '123456',
})
const otpLoading = ref(false)

async function testOtpMail() {
  otpLoading.value = true
  try {
    await $fetch('/api/mail/otp', {
      method: 'POST',
      body: {
        email: otpTest.value.email,
        otp: otpTest.value.otp,
      },
    })
    toast.success('OTP email sent')
  } catch (error) {
    toast.error('Failed to send OTP email')
  }
  otpLoading.value = false
}

useSeoMeta({
  title: 'Email Tests',
})
</script>

<template>
  <PageSection title="Administration" description="Send yourself each email to check it.">
    <template #tabs>
      <NavigationTabs where="admin" />
    </template>

    <SettingsCard title="Test new user email" description="Send a test email to a new user">
      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField label="Email">
          <UInput v-model="newUser.email" class="w-full" placeholder="recipient@example.com" />
        </UFormField>
        <UFormField label="Username">
          <UInput v-model="newUser.username" class="w-full" placeholder="username" />
        </UFormField>
      </div>
      <UButton
        label="Send email"
        size="sm"
        variant="outline"
        icon="lucide:mail"
        :loading
        class="size-fit"
        @click="testNewUserMail"
      />
    </SettingsCard>

    <SettingsCard title="Test invitation email" description="Send a test invitation email">
      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField label="Email">
          <UInput v-model="invitationTest.email" class="w-full" placeholder="recipient@example.com" />
        </UFormField>
        <UFormField label="Team Name">
          <UInput v-model="invitationTest.teamName" class="w-full" placeholder="Acme Corp" />
        </UFormField>
        <UFormField label="Inviter Name">
          <UInput v-model="invitationTest.inviterName" class="w-full" placeholder="Hugo" />
        </UFormField>
        <UFormField label="Role">
          <USelect
            v-model="invitationTest.role"
            :items="[
              { label: 'Member', value: TeamRole.MEMBER },
              { label: 'Admin', value: TeamRole.ADMIN },
              { label: 'Owner', value: TeamRole.OWNER },
            ]"
            value-attribute="value"
            option-attribute="label"
          />
        </UFormField>
      </div>
      <UButton
        label="Send invitation email"
        size="sm"
        variant="outline"
        icon="lucide:mail"
        :loading="invitationLoading"
        class="size-fit"
        @click="testInvitationMail"
      />
    </SettingsCard>

    <SettingsCard title="Test OTP email" description="Send a test OTP verification email">
      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField label="Email">
          <UInput v-model="otpTest.email" class="w-full" placeholder="recipient@example.com" />
        </UFormField>
        <UFormField label="OTP Code">
          <UInput v-model="otpTest.otp" class="w-full" placeholder="123456" maxlength="6" />
        </UFormField>
      </div>
      <UButton
        label="Send OTP email"
        size="sm"
        variant="outline"
        icon="lucide:mail"
        :loading="otpLoading"
        class="size-fit"
        @click="testOtpMail"
      />
    </SettingsCard>
  </PageSection>
</template>
