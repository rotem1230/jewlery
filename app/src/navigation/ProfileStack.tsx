import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { ProfileScreen } from '../screens/shared/ProfileScreen'
import { TermsScreen } from '../screens/shared/TermsScreen'
import { FaqScreen } from '../screens/shared/FaqScreen'
import { PricingScreen } from '../screens/designer/SubscriptionScreen'
import { BusinessProfileFormScreen } from '../screens/shared/BusinessProfileFormScreen'
import { BusinessProfilePreviewScreen } from '../screens/shared/BusinessProfilePreviewScreen'
import { BusinessProfileViewScreen } from '../screens/shared/BusinessProfileViewScreen'
import { AdminFinanceScreen } from '../screens/admin/AdminFinanceScreen'
import { AdminHomeScreen } from '../screens/admin/AdminHomeScreen'
import { AdminJewelryScreen } from '../screens/admin/AdminJewelryScreen'
import { AdminPaymentsScreen } from '../screens/admin/AdminPaymentsScreen'
import { AdminPlanEditScreen } from '../screens/admin/AdminPlanEditScreen'
import { AdminPlansScreen } from '../screens/admin/AdminPlansScreen'
import { AdminReviewScreen } from '../screens/admin/AdminReviewScreen'
import { AdminSubscriptionsScreen } from '../screens/admin/AdminSubscriptionsScreen'
import { AdminUsageScreen } from '../screens/admin/AdminUsageScreen'
import { AdminUsersScreen } from '../screens/admin/AdminUsersScreen'
import { AdminUserScreen } from '../screens/admin/AdminUserScreen'
import { AdminChatReportsScreen } from '../screens/admin/AdminChatReportsScreen'
import { AdminAnalyticsScreen } from '../screens/admin/AdminAnalyticsScreen'
import { AdminContentScreen } from '../screens/admin/AdminContentScreen'
import { AdminContentEditScreen } from '../screens/admin/AdminContentEditScreen'
import { AdminCatalogScreen } from '../screens/admin/AdminCatalogScreen'
import { useAppSelector } from '../store/hooks'
import { RenderBalanceScreen } from '../screens/shared/settings/RenderBalanceScreen'
import { NotificationSettingsScreen } from '../screens/shared/settings/NotificationSettingsScreen'
import { LanguageSettingsScreen } from '../screens/shared/settings/LanguageSettingsScreen'
import { UnitSettingsScreen } from '../screens/shared/settings/UnitSettingsScreen'
import { ProfileDetailsScreen } from '../screens/shared/settings/ProfileDetailsScreen'
import { AdminBannersScreen } from '../screens/admin/AdminBannersScreen'
import { ContactSupportScreen } from '../screens/shared/settings/ContactSupportScreen'
import { AboutScreen } from '../screens/shared/settings/AboutScreen'
import { PrivacyCenterScreen } from '../screens/shared/settings/PrivacyCenterScreen'
import type { ProfileStackParamList } from './types'

const Stack = createNativeStackNavigator<ProfileStackParamList>()

export function ProfileStack() {
  const isJeweler = useAppSelector((s) => s.auth.user?.activeRole === 'JEWELER')

  return (
    <Stack.Navigator
      screenOptions={{ headerShown: false }}
      initialRouteName={isJeweler ? 'BusinessProfileView' : 'ProfileHome'}
    >
      <Stack.Screen name="ProfileHome" component={ProfileScreen} />
      <Stack.Screen name="Terms" component={TermsScreen} />
      <Stack.Screen name="Faq" component={FaqScreen} />
      <Stack.Screen name="Pricing" component={PricingScreen} />
      <Stack.Screen
        name="BusinessProfileForm"
        component={BusinessProfileFormScreen}
        initialParams={{ mode: 'edit' }}
      />
      <Stack.Screen name="BusinessProfilePreview" component={BusinessProfilePreviewScreen} />
      <Stack.Screen name="BusinessProfileView" component={BusinessProfileViewScreen} />
      <Stack.Screen name="AdminHome" component={AdminHomeScreen} />
      <Stack.Screen name="AdminUsers" component={AdminUsersScreen} />
      <Stack.Screen name="AdminUser" component={AdminUserScreen} />
      <Stack.Screen name="AdminChatReports" component={AdminChatReportsScreen} />
      <Stack.Screen name="AdminAnalytics" component={AdminAnalyticsScreen} />
      <Stack.Screen name="AdminContent" component={AdminContentScreen} />
      <Stack.Screen name="AdminContentEdit" component={AdminContentEditScreen} />
      <Stack.Screen name="AdminCatalog" component={AdminCatalogScreen} />
      <Stack.Screen name="AdminPlans" component={AdminPlansScreen} />
      <Stack.Screen name="AdminPlanEdit" component={AdminPlanEditScreen} />
      <Stack.Screen name="AdminSubscriptions" component={AdminSubscriptionsScreen} />
      <Stack.Screen name="AdminFinance" component={AdminFinanceScreen} />
      <Stack.Screen name="AdminUsage" component={AdminUsageScreen} />
      <Stack.Screen name="AdminPayments" component={AdminPaymentsScreen} />
      <Stack.Screen name="AdminJewelry" component={AdminJewelryScreen} />
      <Stack.Screen name="AdminReview" component={AdminReviewScreen} />
      <Stack.Screen name="RenderBalance" component={RenderBalanceScreen} />
      <Stack.Screen name="NotificationSettings" component={NotificationSettingsScreen} />
      <Stack.Screen name="LanguageSettings" component={LanguageSettingsScreen} />
      <Stack.Screen name="UnitSettings" component={UnitSettingsScreen} />
      <Stack.Screen name="ProfileDetails" component={ProfileDetailsScreen} />
      <Stack.Screen name="AdminBanners" component={AdminBannersScreen} />
      <Stack.Screen name="ContactSupport" component={ContactSupportScreen} />
      <Stack.Screen name="About" component={AboutScreen} />
      <Stack.Screen name="PrivacyCenter" component={PrivacyCenterScreen} />
    </Stack.Navigator>
  )
}
