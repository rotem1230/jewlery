// iOS Simulator fixtures only. The store archive uses the shipping entry point from the release branch.
import './global.css'
import { StatusBar, Settings } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { Provider } from 'react-redux'
import { NavigationContainer } from '@react-navigation/native'
import { store, setSession, setAccountAge } from './src/store/store'
import { DesignerTabs } from './src/navigation/DesignerTabs'
import { setLocale } from './src/i18n'
const scene = Settings.get('MJScene') || 'stones'
const en = Settings.get('MJLanguage') === 'en'
setLocale(en ? 'en' : 'he')
const earrings = scene === 'clasp', chain = scene === 'chain'
const code = earrings ? 'EARRINGS' : chain ? 'BRACELET' : 'RING'
const jewel = scene === 'metal' ? 'EMERALD' : scene === 'stones' ? 'SAPPHIRE' : 'DIAMOND'
const draft = {
  id:'fixture',ownerUserId:'fixture-user',itemTypeId:'fixture-type',status:'DRAFT',version:1,lockedFields:[],
  itemType:{id:'fixture-type',code,labelHe:earrings?'עגילים':chain?'צמיד':'טבעת',labelEn:code},
  parameters:{
    size:earrings ? {earringStyleCode:'STUD'} : chain ? {wristCircumferenceCm:16.5} : {standard:'EU',sizeCode:'54',bandWidthMm:3},
    metal:{metalCode:scene==='finish'?'ROSE_GOLD':'YELLOW_GOLD',purityCode:'18K',...(chain?{chain:{styleCode:'CABLE',widthMm:4,thicknessMm:1.2}}:{})},
    setting:{headCode:'BASKET',prongCount:4,...(!earrings&&!chain?{band:{settingCode:'PAVE',stoneCode:'DIAMOND',colorCode:'CRYSTAL',stoneSizeMm:1.5,rows:1,placement:{angleDeg:90}}}:{})},
    stones:[{stoneCode:jewel,cutCode:scene==='metal'?'EMERALD':'OVAL',colorCode:jewel==='DIAMOND'?'CRYSTAL':jewel,sizeMm:5.5,placement:{angleDeg:90,offsetMm:0,rotationDeg:0}}],
    elements:[]
  }
}
store.dispatch(setSession({user:{id:'fixture-user',roles:['DESIGNER'],activeRole:'DESIGNER',firstName:'Noa'},accessToken:'',refreshToken:'',persist:false}))
store.dispatch(setAccountAge({status:'ADULT',scopes:[]}))
const originalFetch = global.fetch
global.fetch = async (url,opts) => {
  if (!String(url).startsWith('https://api.malinovskyjewelry.com/api/v1/')) return originalFetch(url,opts)
  const data = String(url).endsWith('/designs/fixture') ? draft : []
  return new Response(JSON.stringify({success:true,data}),{status:200,headers:{'Content-Type':'application/json'}})
}
const initialState = {index:0,routes:[{name:'Home',state:{index:1,routes:[{name:'HomeMain'},scene==='category'?{name:'CategorySelect'}:{name:'DesignStudio',params:{designId:'fixture',start:true}}]}}]}
export default function ScreenshotApp(){
 return <GestureHandlerRootView style={{flex:1}}><SafeAreaProvider><Provider store={store}>
    <StatusBar barStyle="dark-content"/><NavigationContainer initialState={initialState}><DesignerTabs/></NavigationContainer>
  </Provider></SafeAreaProvider></GestureHandlerRootView>
}
